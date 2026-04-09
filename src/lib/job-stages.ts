export const JOB_STAGES = [
  "Scanning source",
  "Classifying document",
  "Extracting fields",
  "Clustering claims",
  "Applying rules",
  "Ready for review",
] as const;

export type JobStage = (typeof JOB_STAGES)[number];
