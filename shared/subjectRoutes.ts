export const SUBJECT_ROUTES = {
  platform: "/platform",
  workflow: "/workflow",
  security: "/security",
  resources: "/resources",
  dashboard: "/dashboard",
  documents: "/documents",
  templates: "/templates",
  contacts: "/contacts",
  team: "/team",
  settings: "/settings",
  help: "/help",
  notifications: "/notifications",
  activity: "/activity",
  terms: "/terms",
  privacy: "/privacy",
  support: "/support",
} as const;

export const PRIMARY_SUBJECT_ROUTES = Object.values(SUBJECT_ROUTES);
