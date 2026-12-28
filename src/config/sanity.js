import { DATASET, PROJECT_ID } from './project.js'

// Goes through functions/api/sanity, which holds the token
export const sanityConfig = {
  projectId: PROJECT_ID,
  dataset: DATASET,
  apiVersion: '2026-05-14',
  useCdn: false,
  apiHost: `${location.origin}/api/sanity`,
  useProjectHostname: false,
}
