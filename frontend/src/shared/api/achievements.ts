import axios from 'axios';

export const achievementCatalogQueryKey = ['achievement-catalog'] as const;

interface AchievementCount {
  achievement_id: string;
  player_count: number;
}

interface AchievementPlayerPage {
  players: Array<{ user_id: string; display_name: string }>;
  has_more: boolean;
}

export async function fetchAchievementCounts(signal?: AbortSignal): Promise<AchievementCount[]> {
  const response = await axios.get('/api/achievements/catalog', { signal });
  return response.data;
}

export async function fetchAchievementPlayers(
  achievementId: string,
  page: number,
  signal?: AbortSignal,
): Promise<AchievementPlayerPage> {
  const response = await axios.get(`/api/achievements/catalog/${encodeURIComponent(achievementId)}`, {
    params: { page },
    signal,
  });
  return response.data;
}

export interface ManualAchievementOverride {
  achievement_id: string;
  earned: boolean;
}

export async function fetchManualAchievements(
  userId: string,
): Promise<ManualAchievementOverride[]> {
  const response = await axios.get(`/api/achievements/manual/${encodeURIComponent(userId)}`);
  return response.data;
}

export async function setManualAchievement(
  userId: string,
  achievementId: string,
  earned: boolean,
): Promise<void> {
  await axios.post(`/api/admin/achievements/${encodeURIComponent(userId)}`, {
    achievement_id: achievementId,
    earned,
  });
}
