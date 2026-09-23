export interface UserProfile {
  id: string;
  uid: string; // Firebase auth UID
  name: string;
  email: string;
  college?: string; // Made optional for Google sign-in
  location?: string; // Made optional for Google sign-in
  skills: string[];
  bio: string;
  availableFor?: 'online' | 'in-person' | 'both'; // Made optional for Google sign-in
  lookingForTeam: boolean;
  avatar?: string;
  // Social links
  linkedin?: string;
  github?: string;
  portfolio?: string;
  // Additional profile info
  experience?: string; // Beginner, Intermediate, Advanced
  interests?: string[];
  timezone?: string;
  gender?: 'male' | 'female' | 'non-binary' | 'prefer-not-to-say';
  // Work Style (for Synergy Matching)
  workStyle?: {
    goal?: 'win' | 'learn';
    timePreference?: 'night-owl' | 'early-bird' | 'flexible';
    commitment?: 'full-time' | 'part-time' | 'casual';
    hoursAvailable?: number;
    preferredRole?: string;
    workingHours?: string;
    communicationStyle?: string;
    commitmentLevel?: string;
  };
  // Reliability Badge
  reliabilityScore?: number;
  reliabilityLevel?: 'newbie' | 'reliable' | 'finisher' | 'legend';
  projectsCompleted?: number;
  // GitHub Verification (Proof of Work)
  githubVerified?: boolean;
  githubUsername?: string;
  githubActivity?: {
    username: string;
    totalEvents: number;
    pushEvents: number;
    lastActivityDate: Date | null;
    isActive: boolean;
    activityLevel: 'inactive' | 'low' | 'moderate' | 'high' | 'very-high';
    repositories: string[];
    languages: string[];
    verifiedAt: Date;
  };
  // Admin & moderation
  isAdmin?: boolean;
  isBlocked?: boolean;
  blockedAt?: Date;
  createdAt: Date;
  updatedAt?: Date;
}

export interface User extends UserProfile {}

export interface TeamTask {
  id: string;
  title: string;
  description?: string;
  category: 'Frontend' | 'Backend' | 'API' | 'UI/UX' | 'Database' | 'AI/ML' | 'Testing' | 'DevOps' | 'Documentation' | 'General' | string;
  assignedTo?: string; // User ID or empty for unassigned
  assignedToName?: string;
  assignedToAvatar?: string | null;
  status: 'todo' | 'in-progress' | 'completed';
  priority?: 'low' | 'medium' | 'high';
  dueDate?: string;
  createdAt: string; // ISO string
  createdBy: string; // User ID
  completedAt?: string;
}

export interface TeamChatAttachment {
  type: 'image' | 'link' | 'document';
  url?: string; // For links or direct image URLs
  data?: string; // Base64 data for images or text snippet for documents (stored directly in Firestore)
  content?: string; // Text snippet content for document/code
  title?: string; // Optional title for link or snippet
  name?: string; // Filename or link title
  size?: number; // Size in bytes
}

export interface HackathonTeam {
  id: string;
  name: string;
  memberIds: string[]; // User IDs in this team
  leaderId: string; // Team leader who can manage the team
  createdAt: Date;
  // Project Details
  projectTitle?: string;
  projectDescription?: string;
  projectDomain?: string; // e.g., AI/ML, Web3, FinTech, HealthTech, etc.
  techStack?: string[]; // Technologies being used
  projectStatus?: 'planning' | 'in-progress' | 'completed';
  repoUrl?: string; // GitHub / Git repo link
  demoUrl?: string; // Live demo / Figma link
  tasks?: TeamTask[]; // Task management
  status?: string;
  // Team-specific commitment tracking (per-team commitment)
  committedMemberIds?: string[]; // User IDs who committed to THIS team
  isTeamLocked?: boolean; // True when all members of THIS team have committed
  teamLockedAt?: Date; // Timestamp when THIS team was locked
}

export interface Hackathon {
  id: string;
  title: string;
  description: string; // includes info about member requirements
  venue: string;
  location: string;
  date: string; // ISO format date
  time: string; // HH:mm format
  mode: 'online' | 'in-person' | 'both';
  requiredSkills?: string[]; // filter tags for technical skills
  technologies?: string[]; // technology domains and areas of interest
  teamSize: number; // Number of members required
  preferredGender?: 'male' | 'female' | 'mixed' | 'any'; // Gender preference
  creatorId: string;
  creatorName: string;
  creatorAvatar?: string;
  image?: string;
  image_url?: string; // For backward compatibility
  prizes?: string[]; // Prize information
  status: 'open' | 'in-progress' | 'completed'; // open for registrations, in-progress for working, completed for feedback
  teamMembers?: string[]; // array of user IDs who joined (all participants)
  teams?: HackathonTeam[]; // Small teams within the hackathon for feedback
  // Team Contract (Anti-Ghosting Lock)
  committedMembers?: string[]; // User IDs who clicked "Start Project"
  isTeamLocked?: boolean; // True when all members have committed
  teamLockedAt?: Date; // Timestamp when team was locked
  generalChat: HackathonChatMessage[];
  createdAt: Date;
  updatedAt?: Date;
}

export interface HackathonChatMessage {
  id: string;
  hackathonId: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  content: string;
  createdAt: Date;
  type: 'text' | 'image' | 'link';
}

export interface DirectMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  recipientId: string;
  content: string;
  createdAt: Date;
  read: boolean;
  edited?: boolean;
  editedAt?: Date;
}

export interface BlogPost {
  id: string;
  title: string;
  content: string;
  excerpt: string;
  author: User;
  tags: string[];
  likes: number;
  comments: number;
  createdAt: string;
  image?: string;
}

export interface Issue {
  id: string;
  title: string;
  description: string;
  status: 'open' | 'in-progress' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'critical';
  author: User;
  assignee?: User;
  hackathonId?: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Announcement {
  id: string;
  hackathonId: string;
  title: string;
  content: string;
  author: User;
  createdAt: string;
  isPinned: boolean;
}

export interface ChatMessage {
  id: string;
  hackathonId: string;
  content: string;
  author: User;
  createdAt: string;
  type: 'text' | 'image' | 'link';
}
