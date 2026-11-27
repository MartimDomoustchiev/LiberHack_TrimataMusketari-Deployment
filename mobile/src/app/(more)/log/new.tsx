import AchievementForm from '@/features/progress/AchievementForm';

// Log an achievement; /log/new?step=<id> preselects a path step
export default function NewAchievement() {
  return <AchievementForm mode="new" />;
}
