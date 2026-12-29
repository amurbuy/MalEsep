const key = (userId: string) => `malesep.lastFarm.${userId}`

export const saveLastFarm = (userId: string, farmId: string) =>
  localStorage.setItem(key(userId), farmId)

export const readLastFarm = (userId: string) => localStorage.getItem(key(userId))
