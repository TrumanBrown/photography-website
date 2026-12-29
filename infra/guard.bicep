// The bill's safety net: a switch that turns photos off when something is
// downloading them without end, and a monthly budget that emails the owner.
//
// Pay-as-you-go has no spending limit, and photos are public by URL at $0.087
// a GB after the first 100 GB of a month. So two alerts watch what's sent to
// the public, and either one starts a Logic App that sets the storage account's
// `allowBlobPublicAccess` to false. The pages stay up, without photos, until
// someone runs:
//
//   az storage account update -g <group> -n <account> --allow-blob-public-access true
//
// Deployed by hand by the subscription's owner, never by the Infra workflow:
//
//   az deployment group create -g rg-photography-prod -f infra/guard.bicep \
//     -p storageAccountName=<account>
//
// It has to give the Logic App a role on the storage account, and the workflow's
// identity can only assign the three roles the site needs
// (scripts/setup-federated-credential.sh). Widening that for this one resource
// would be the wrong trade. An Infra run also turns public access back on,
// since storage.bicep sets it (docs/azure.md, "The photo switch").

@description('The storage account that holds the photos.')
param storageAccountName string

@description('Region.')
param location string = resourceGroup().location

@description('GB sent to the public in an hour that turns the photos off. The busiest hour so far was about 10.')
param hourlyLimitGb int = 20

@description('GB sent to the public in a day that turns the photos off. The busiest day so far was 24.')
param dailyLimitGb int = 40

@description('Monthly budget in dollars. It only sends email.')
param monthlyBudget int = 15

@description('First day of the month the budget starts in. It can\'t change once the budget exists.')
param budgetStart string = '2027-01-01'

param tags object = {
  project: 'photography-website'
  managedBy: 'guard.bicep'
}

var gigabyte = 1000000000
var ownerRoleId = '8e3af657-a8ff-443c-a75c-2fe8c4bcb635'
var storageAccountContributorRoleId = '17d1049b-9a84-46fb-8f53-869881c3d3ab'

resource storage 'Microsoft.Storage/storageAccounts@2024-01-01' existing = {
  name: storageAccountName
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2024-01-01' existing = {
  parent: storage
  name: 'default'
}

resource photoSwitch 'Microsoft.Logic/workflows@2019-05-01' = {
  name: 'logic-photography-photo-switch'
  location: location
  tags: tags
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    state: 'Enabled'
    definition: {
      '$schema': 'https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#'
      contentVersion: '1.0.0.0'
      triggers: {
        manual: {
          type: 'Request'
          kind: 'Http'
          inputs: {
            schema: {}
          }
        }
      }
      actions: {
        // An alert also calls when it clears. Only a new one turns photos off.
        If_it_fired: {
          type: 'If'
          expression: {
            equals: [
              '@triggerBody()?[\'data\']?[\'essentials\']?[\'monitorCondition\']'
              'Fired'
            ]
          }
          actions: {
            Turn_photos_off: {
              type: 'Http'
              inputs: {
                method: 'PATCH'
                uri: '${environment().resourceManager}${substring(storage.id, 1)}?api-version=2024-01-01'
                body: {
                  properties: {
                    allowBlobPublicAccess: false
                  }
                }
                authentication: {
                  type: 'ManagedServiceIdentity'
                  audience: environment().resourceManager
                }
              }
            }
          }
          runAfter: {}
        }
      }
    }
  }
}

resource switchRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(storage.id, photoSwitch.id, storageAccountContributorRoleId)
  scope: storage
  properties: {
    principalId: photoSwitch.identity.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', storageAccountContributorRoleId)
  }
}

resource notify 'Microsoft.Insights/actionGroups@2023-01-01' = {
  name: 'photo-switch'
  location: 'global'
  tags: tags
  properties: {
    groupShortName: 'photoswitch'
    enabled: true
    // Emails whoever owns the subscription, so no address is in the repo.
    armRoleReceivers: [
      {
        name: 'owner'
        roleId: ownerRoleId
        useCommonAlertSchema: true
      }
    ]
    logicAppReceivers: [
      {
        name: 'turn-photos-off'
        resourceId: photoSwitch.id
        callbackUrl: listCallbackUrl('${photoSwitch.id}/triggers/manual', '2019-05-01').value
        useCommonAlertSchema: true
      }
    ]
  }
}

var limits = [
  {
    name: 'photos-hourly-limit'
    window: 'PT1H'
    every: 'PT5M'
    gb: hourlyLimitGb
  }
  {
    name: 'photos-daily-limit'
    window: 'P1D'
    every: 'PT1H'
    gb: dailyLimitGb
  }
]

resource alerts 'Microsoft.Insights/metricAlerts@2018-03-01' = [
  for limit in limits: {
    name: limit.name
    location: 'global'
    tags: tags
    properties: {
      description: 'More than ${limit.gb} GB of photos sent to the public in ${limit.window}. Photos are switched off.'
      severity: 1
      enabled: true
      scopes: [blobService.id]
      evaluationFrequency: limit.every
      windowSize: limit.window
      autoMitigate: true
      criteria: {
        'odata.type': 'Microsoft.Azure.Monitor.SingleResourceMultipleMetricCriteria'
        allOf: [
          {
            name: 'public-egress'
            criterionType: 'StaticThresholdCriterion'
            metricNamespace: 'Microsoft.Storage/storageAccounts/blobServices'
            metricName: 'Egress'
            dimensions: [
              {
                name: 'Authentication'
                operator: 'Include'
                values: ['Anonymous']
              }
            ]
            operator: 'GreaterThan'
            threshold: limit.gb * gigabyte
            timeAggregation: 'Total'
          }
        ]
      }
      actions: [
        {
          actionGroupId: notify.id
        }
      ]
    }
  }
]

resource budget 'Microsoft.Consumption/budgets@2023-11-01' = {
  name: 'photography-website'
  properties: {
    category: 'Cost'
    amount: monthlyBudget
    timeGrain: 'Monthly'
    timePeriod: {
      startDate: budgetStart
    }
    notifications: {
      half: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 50
        thresholdType: 'Actual'
        contactEmails: []
        contactRoles: ['Owner']
      }
      most: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 80
        thresholdType: 'Actual'
        contactEmails: []
        contactRoles: ['Owner']
      }
      all: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 100
        thresholdType: 'Actual'
        contactEmails: []
        contactRoles: ['Owner']
      }
      heading_over: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 100
        thresholdType: 'Forecasted'
        contactEmails: []
        contactRoles: ['Owner']
      }
    }
  }
}

output switchName string = photoSwitch.name
