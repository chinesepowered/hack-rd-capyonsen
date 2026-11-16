// Every Redis key the app uses. Data is siloed per subreddit installation.

export const keys = {
  /** hash: the spring and metadata behind a post */
  post: (postId: string) => `co:post:${postId}`,
  /** zset: every post this app created, scored by creation time */
  posts: () => 'co:posts',
  /** string: post id of the daily post for a date */
  daily: (dateKey: string) => `co:daily:${dateKey}`,
  /** string: post id of the newest daily post */
  latestDaily: () => 'co:daily:latest',
  /** string: daily post counter ("#12") */
  dayCounter: () => 'co:counter:day',
  /** hash: userId -> play record JSON, per post */
  plays: (postId: string) => `co:play:${postId}`,
  /** zset: userId -> rank key (lower is better), per post */
  leaderboard: (postId: string) => `co:lb:${postId}`,
  /** hash: streak and preferences for one player */
  user: (userId: string) => `co:user:${userId}`,
  /** hash: springId -> '1' for springs this player puffed */
  userPuffs: (userId: string) => `co:user:${userId}:puffed`,
  /** hash: springId -> solve time for springs this player solved */
  userSprings: (userId: string) => `co:user:${userId}:solved`,
  /** string counter: springs a player submitted on a date */
  userSubmits: (userId: string, dateKey: string) => `co:user:${userId}:submits:${dateKey}`,
  /** zset: username -> last day their soak flair was earned */
  flairs: () => 'co:flairs',
  /** string: spring id counter */
  springCounter: () => 'co:counter:spring',
  /** hash: a community spring */
  spring: (springId: string) => `co:spring:${springId}`,
  /** hash: userId -> '1', one steam puff per player */
  springPuffs: (springId: string) => `co:spring:${springId}:puffs`,
  /** zset: springId -> puffs */
  springsTop: () => 'co:springs:top',
  /** zset: springId -> created time */
  springsNew: () => 'co:springs:new',
};

/** Player data is kept for 30 days after the last activity (Devvit data guidance). */
export const USER_TTL_SECONDS = 30 * 24 * 60 * 60;
