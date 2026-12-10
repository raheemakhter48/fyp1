export interface AppBrand {
  bg: string;
  color: string;
  symbol: string;
}

export function getAppBrand(packageName: string, appName: string): AppBrand {
  const pkg = (packageName || '').toLowerCase();
  const name = (appName || '').toLowerCase();

  if (pkg.includes('whatsapp') || name.includes('whatsapp')) {
    return { bg: '#25D366', color: '#FFFFFF', symbol: '💬' };
  }
  if (pkg.includes('instagram') || name.includes('instagram')) {
    return { bg: '#E1306C', color: '#FFFFFF', symbol: '📸' };
  }
  if (pkg.includes('facebook') || name.includes('facebook') || pkg.includes('katana')) {
    return { bg: '#1877F2', color: '#FFFFFF', symbol: '👤' };
  }
  if (pkg.includes('snapchat') || name.includes('snapchat')) {
    return { bg: '#FFFC00', color: '#000000', symbol: '👻' };
  }
  if (pkg.includes('youtube') || name.includes('youtube')) {
    return { bg: '#FF0000', color: '#FFFFFF', symbol: '▶' };
  }
  if (pkg.includes('chrome') || name.includes('chrome') || pkg.includes('browser')) {
    return { bg: '#4285F4', color: '#FFFFFF', symbol: '🌐' };
  }
  if (pkg.includes('spotify') || name.includes('spotify')) {
    return { bg: '#1DB954', color: '#FFFFFF', symbol: '🎵' };
  }
  if (pkg.includes('tiktok') || name.includes('tiktok') || pkg.includes('musically')) {
    return { bg: '#000000', color: '#FFFFFF', symbol: '🎵' };
  }
  if (pkg.includes('twitter') || pkg.includes('x.android') || name.includes('twitter')) {
    return { bg: '#1DA1F2', color: '#FFFFFF', symbol: '𝕏' };
  }
  if (pkg.includes('netflix') || name.includes('netflix')) {
    return { bg: '#E50914', color: '#FFFFFF', symbol: '🎬' };
  }
  if (pkg.includes('launcher') || name.includes('launcher')) {
    return { bg: '#6366F1', color: '#FFFFFF', symbol: '🚀' };
  }
  if (pkg.includes('whisk') || name.includes('flow')) {
    return { bg: '#8B5CF6', color: '#FFFFFF', symbol: '⚡' };
  }

  // Fallback hashing color generator
  const initials = (appName || packageName || 'APP').slice(0, 2).toUpperCase();
  const colors = ['#3B82F6', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6', '#06B6D4'];
  let hash = 0;
  for (let i = 0; i < pkg.length; i++) {
    hash = pkg.charCodeAt(i) + ((hash << 5) - hash);
  }
  const bg = colors[Math.abs(hash) % colors.length];
  return { bg, color: '#FFFFFF', symbol: initials };
}
