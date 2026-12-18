/**
 * Names for what the front door reports to the analytics beacon, shared by
 * the page's markup (data-track-section, data-track) and the admin panel,
 * which turns them back into words. A name is lowercase letters, digits and
 * : . _ - (api/track/payload.js checks the same pattern), at most 60 long.
 *
 * Names from the Weekdays side and the resume, which came off the site on
 * 2026-12-04, keep their words so the admin panel can still read old visits.
 */
import { LINKS, PROJECTS, type Project } from "./about";

export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function cap(name: string): string {
  return name.slice(0, 60).replace(/-+$/, "");
}

export function projectName(project: Project, part?: string): string {
  return cap(`project:${slug(project.repo)}${part ? `:${part}` : ""}`);
}

export function railName(label: string): string {
  return cap(`rail:${slug(label)}`);
}

const SECTIONS: Record<string, string> = {
  intro: "the opening line",
  summary: "the summary",
  projects: "Side projects",
  school: "School",
  skills: "Skills",
};

const CLICKS: Record<string, string> = {
  "resume-pdf": "Resume (PDF)",
  "write-to-me": "Write to me",
  linkedin: "LinkedIn",
  "github-profile": "More on GitHub",
  "rail:name": "my name (home)",
  "rail:photographs": "Photographs in the rail",
  "rail:things-to-try": "Things to try in the rail",
  "rail:about-me": "About me in the rail",
  "rail:everest-photo": "the Everest photo",
  "rail:resume-pdf": "Resume (PDF) in the rail",
  "rail:write-to-me": "Write to me in the rail",
  "title:photographs": "Photographs on the title screen",
  "title:things-to-try": "Things to try on the title screen",
  "title:about": "About me on the title screen",
  "title:projects": "Side projects on the title screen",
  "title:work": "Work on the title screen",
  "title:resume-pdf": "Resume (PDF) on the title screen",
  "title:write-to-me": "Write to me on the title screen",
  "title:linkedin": "LinkedIn on the title screen",
  "title:github": "GitHub on the title screen",
  "title:photo": "the title screen's photo in its session",
  "projects:prev": "the side projects' back arrow",
  "projects:next": "the side projects' next arrow",
};

const PROJECT_PARTS: Record<string, string> = {
  name: "name",
  code: "Code on GitHub",
  readme: "the panel's README",
  youtube: "Watch on YouTube",
  play: "the video",
  session: "the newest session",
  pause: "Pause",
};

const ABOUT: Record<string, string> = {
  "title-screen": "← Title screen",
  photographs: "Photographs",
  "things-to-try": "Things to try",
  "everest-photo": "the Everest photo",
  github: "GitHub",
  linkedin: "LinkedIn",
  inaturalist: "iNaturalist",
  instagram: "Instagram",
  "write-to-me": "Write to me",
  lens: "a lens",
  "lens-photo": "a lens's photo",
  shoot: "the camera's Shoot",
  animal: "an animal",
  hobby: "a hobby",
};

/** Words for a section or click name, for the admin panel. */
export function trackLabel(name: string): string {
  if (SECTIONS[name]) return SECTIONS[name];
  if (CLICKS[name]) return CLICKS[name];
  if (name.startsWith("about:")) {
    const [, what, which] = name.split(":");
    const words = ABOUT[what] ?? what;
    return `${which ? `${words} (${which})` : words} on About me`;
  }
  if (name.startsWith("job:")) return "a job on the resume";
  for (const project of PROJECTS) {
    if (name === projectName(project)) return project.name;
    for (const [part, words] of Object.entries(PROJECT_PARTS)) {
      if (name === projectName(project, part))
        return `${project.name}: ${words}`;
    }
  }
  for (const link of LINKS) {
    if (name === railName(link.label)) return `${link.label} in the rail`;
  }
  if (name === railName("Instagram")) return "Instagram in the rail";
  return name;
}
