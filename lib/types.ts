export type EventType = 'event' | 'hackathon';
export const EVENT_CATEGORIES = ['Hackathon', 'Workshop', 'Contest', 'Meetup', 'Sprint', 'Design jam'] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];
export const PUBLISHABLE_EVENT_CATEGORIES = EVENT_CATEGORIES;
export type PublishableEventCategory = EventCategory;
export const EVENT_MODES = ['Online', 'Offline'] as const;
export type EventMode = (typeof EVENT_MODES)[number];
export const EVENT_LOCATIONS = ['In campus', 'Out of campus'] as const;
export type EventWhere = (typeof EVENT_LOCATIONS)[number];

interface CampusEventBase {
  id: string;
  title: string;
  type: EventType;
  category: EventCategory;
  mode: EventMode;
  where: EventWhere;
  place: string;
  /** YYYY-MM-DD */
  start: string;
  /** YYYY-MM-DD, for multi-day events */
  end?: string;
  /** YYYY-MM-DD, last day to register */
  registrationDeadline: string;
  capacity: number;
  registerUrl?: string;
  imageUrl?: string | null;
}

export type CampusEvent = CampusEventBase & (
  | { type: 'event' }
  | {
      type: 'hackathon';
      teamSizeMin?: number;
      teamSizeMax?: number;
      theme?: string;
      prize?: string;
      rules?: string[];
    }
);

// External listings never have CampusHub registration or attendance records.
export type ExternalEvent = Pick<CampusEvent,
  'id' | 'title' | 'start' | 'end' | 'category' | 'mode' | 'where' | 'place'
> & {
  type: 'external';
  source: string;
  sourceUrl: string;
  /** ISO timestamp when only the application deadline is known; start is for list sorting, not scheduling. */
  deadlineAt?: string;
  attributionUrl?: string;
  sourcePlatform?: string;
};

export type LiveEventFeed = {
  events: ExternalEvent[];
  updatedAt: string;
  partial: boolean;
};

export type NoticeboardCampusEvent = CampusEvent & {
  description: string;
  isPublished: boolean;
  teamSizeMin?: number;
  teamSizeMax?: number;
  theme?: string;
  prize?: string;
  rules?: string[];
};

export type NoticeboardEventInput = {
  title: string;
  type?: EventType;
  category: EventCategory;
  description: string;
  mode: EventMode;
  where: EventWhere;
  place: string;
  start: string;
  end?: string;
  registrationDeadline: string;
  capacity: number;
  isPublished: boolean;
  imageUrl?: string | null;
  teamSizeMin?: number | null;
  teamSizeMax?: number | null;
  theme?: string | null;
  prize?: string | null;
  rules?: string[];
};

export type TeamInvitationStatus = 'pending' | 'accepted' | 'declined';

export type TeamInvitation = {
  id: string;
  teamId?: string;
  teamName: string;
  eventId?: string;
  eventTitle?: string;
  senderId: string;
  senderName: string;
  senderEmail: string;
  receiverId: string;
  receiverName: string;
  receiverEmail: string;
  message: string;
  status: TeamInvitationStatus;
  createdAt: string;
  updatedAt: string;
};

export interface Achievement {
  title: string;
  date: string;
  verified?: boolean;
}

export interface Student {
  id: string;
  name: string;
  handle: string;
  email?: string;
  branch: string;
  year: string;
  bio: string;
  skills: string[];
  lookingForTeam: boolean;
  links: { linkedin?: string; github?: string; x?: string; portfolio?: string };
  achievements: Achievement[];
  /** ids of events the student is attending */
  going: string[];
  /** 0–100, only shown to the student themselves */
  profileCompleteness: number;
  role?: 'organizer' | 'student';
}

export interface Highlight {
  id: string;
  studentId: string;
  text: string;
  badge: string;
}

export type PostTag = 'Need help' | 'Ask' | 'Find teammate' | 'Showcase';

export const FORUM_TAGS = [
  'Python',
  'JavaScript',
  'Java',
  'C/C++',
  'Web',
  'AI/ML',
  'DSA',
  'Git',
  'Other',
] as const;

export type ForumTag = (typeof FORUM_TAGS)[number];
export type CommunityTag = ForumTag;
export const COMMUNITY_TAGS = FORUM_TAGS;
export type ForumPostType = 'question' | 'discussion' | 'announcement';
export type CommunityPostType = ForumPostType;

export type ForumPost = {
  id: string;
  type: ForumPostType;
  title: string;
  content: string;
  authorId: string;
  authorName: string;
  authorEmail: string;
  tags: string[];
  acceptedAnswerId: string | null;
  isReported: boolean;
  createdAt: string;
  updatedAt: string;
  upvotesCount: number;
  answersCount: number;
  hasUpvoted: boolean;
  canDelete: boolean;
};

export type CommunityPost = ForumPost;

export type ForumAnswer = {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorEmail: string;
  content: string;
  isAccepted: boolean;
  isReported: boolean;
  createdAt: string;
  updatedAt: string;
  upvotesCount: number;
  hasUpvoted: boolean;
  canDelete: boolean;
  canAccept: boolean;
};

export type CommunityAnswer = ForumAnswer;

export type Project = {
  id: string;
  title: string;
  shortDescription: string;
  description: string;
  techStack: string[];
  githubUrl: string | null;
  demoUrl: string | null;
  imageUrl: string | null;
  lookingForCollaborators: boolean;
  rolesNeeded: string[];
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  createdAt: string;
  updatedAt: string;
  likesCount: number;
  commentsCount: number;
  hasLiked: boolean;
  hasBookmarked: boolean;
  canEdit: boolean;
};

export type ProjectComment = {
  id: string;
  projectId: string;
  userId: string;
  userName: string;
  userEmail: string;
  content: string;
  createdAt: string;
  canDelete: boolean;
};

export type CollaborationRequest = {
  id: string;
  projectId: string;
  projectTitle: string;
  senderId: string;
  senderName: string;
  senderEmail: string;
  message: string;
  roleInterested: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
};

export type GitHubRepoStats = {
  stars: number;
  forks: number;
  language: string;
  updatedAt: string;
};

export type MentorProfile = {
  id: string;
  userId: string;
  name: string;
  email: string;
  bio: string;
  skills: string[];
  areas: string[];
  availabilitySlots: string[];
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
};

export type MentorshipSession = {
  id: string;
  mentorId: string;
  mentorName: string;
  mentorEmail: string;
  menteeId: string;
  menteeName: string;
  menteeEmail: string;
  slot: string;
  date: string;
  topic: string;
  notes: string;
  status: 'pending' | 'accepted' | 'declined' | 'completed' | 'cancelled';
  createdAt: string;
};

export type CodeReview = {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterEmail: string;
  title: string;
  githubUrl: string | null;
  codeSnippet: string | null;
  language: string;
  notes: string;
  mentorId: string | null;
  mentorName: string | null;
  feedback: string | null;
  status: 'open' | 'claimed' | 'reviewed' | 'resolved';
  createdAt: string;
};

export interface Post {
  id: string;
  tag: PostTag;
  authorId: string;
  /** ISO timestamp */
  createdAt: string;
  title: string;
  body: string;
  score: number;
  replies: number;
  eventId?: string;
}

export const OPPORTUNITY_CATEGORIES = [
  'All',
  'Internships',
  'Open-source programs',
  'Hackathons',
  'Fellowships',
  'Competitions',
  'Research',
] as const;

export type OpportunityCategory =
  | 'Internships'
  | 'Open-source programs'
  | 'Hackathons'
  | 'Fellowships'
  | 'Competitions'
  | 'Research';

export interface Opportunity {
  id: string;
  title: string;
  organization: string;
  category: OpportunityCategory;
  description: string;
  link: string;
  deadline: string; // ISO string
  location: string;
  eligibility: string;
  creatorId?: string | null;
  isBookmarked?: boolean;
  isFromEvents?: boolean;
  eventUrl?: string;
  isClosingSoon?: boolean;
  createdAt: string;
}

export type LeaderboardTimeFilter = 'all' | 'month' | 'week';
export type LeaderboardCategoryFilter = 'overall' | 'events' | 'projects' | 'forum' | 'mentorship';

export interface LeaderboardEntry {
  userId: string;
  name: string;
  email: string;
  courseYear: string | null;
  githubUsername: string | null;
  eventsPoints: number;
  projectsPoints: number;
  forumPoints: number;
  mentorshipPoints: number;
  totalPoints: number;
  score: number;
  rank: number;
  badges: string[];
  firstActivityAt: string;
}

export interface UserLeaderboardPosition {
  userId: string;
  rank: number;
  score: number;
  totalPoints: number;
  pointsToNextRank: number;
  nextRankScore: number;
  badges: string[];
}

export type NotificationType =
  | 'team_invite'
  | 'registration_confirmed'
  | 'waitlist_promoted'
  | 'mentor_session'
  | 'code_review'
  | 'answer_received'
  | 'answer_accepted'
  | 'project_interaction'
  | 'project_comment'
  | 'project_like'
  | 'collaboration_request'
  | 'report_outcome'
  | 'announcement'
  | 'fork'
  | 'system';

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationPreferences {
  userId: string;
  emailNotifications: boolean;
  notifyTeamInvites: boolean;
  notifyEventUpdates: boolean;
  notifyMentorship: boolean;
  notifyForum: boolean;
  notifyProjects: boolean;
}

export type ReportItemType = 'forum_post' | 'forum_answer' | 'project' | 'project_comment' | 'user';
export type ReportStatus = 'pending' | 'reviewed' | 'dismissed' | 'action_taken';

export interface ReportItem {
  id: string;
  reporterId: string;
  reporterName?: string;
  reporterEmail?: string;
  targetAuthorId?: string;
  itemType: ReportItemType;
  itemId: string;
  itemTitle?: string;
  reason: string;
  details?: string | null;
  status: ReportStatus;
  moderatorId?: string | null;
  resolutionNotes?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface ModerationLog {
  id: string;
  moderatorId: string;
  moderatorName?: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: string | null;
  createdAt: string;
}

export interface GlobalSearchResults {
  query: string;
  totalCount: number;
  events: Array<{ id: string; title: string; category: string; start: string; where: string }>;
  projects: Array<{ id: string; title: string; shortDescription: string; techStack: string[] }>;
  forum: Array<{ id: string; title: string; bodySnippet: string; type: string; tags: string[] }>;
  opportunities: Array<{ id: string; title: string; organization: string; category: string; location: string }>;
  students: Array<{ id: string; name: string; courseYear: string | null; skills: string[] }>;
}
