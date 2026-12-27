/** Changes that are not saved yet are kept on the device, one draft for each round. */
export const draftKey = id => `skrive-draft-${id}`
export const hasDraft = id => localStorage.getItem(draftKey(id)) !== null
