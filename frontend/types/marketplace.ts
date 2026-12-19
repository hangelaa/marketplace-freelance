export interface CatalogItem { id: number; name: string }
export type ProjectStatus = "Draft" | "Open" | "In Progress" | "Submitted" | "Requested Revision" | "Completed" | "Cancelled";
export type ProposalStatus = "Pending" | "Accepted" | "Rejected" | "Withdrawn";
export type PricingType = "Fixed" | "Hourly";
export interface Project {
  id: number; title: string; description: string; pricing_type: PricingType;
  budget: string; status: ProjectStatus; deadline: string | null;
  created_at: string; updated_at: string; owner: { id: number; name: string };
  is_owner: boolean; categories: CatalogItem[]; skills: CatalogItem[];
}
export interface ProjectDetail extends Project {
  my_proposal: { id: number; status: ProposalStatus } | null;
  can_submit_proposal: boolean; can_edit: boolean; proposal_count?: number;
}
export interface OwnedProject {
  id: number; title: string; pricing_type: PricingType; budget: string;
  status: ProjectStatus; deadline: string | null; created_at: string;
  proposal_count: number; pending_proposal_count: number; can_edit: boolean; can_publish: boolean;
}
export interface ProjectPayload {
  title: string; description: string; pricing_type: PricingType; budget: string;
  deadline: string | null; category_ids: number[]; skill_ids: number[]; publish?: boolean;
}
export interface Proposal {
  id: number; project_id: number; amount: string; cover_letter: string;
  estimated_hours: string | null; estimated_days: number; status: ProposalStatus; created_at: string;
}
export interface ReceivedProposal extends Proposal {
  freelancer: { id: number; name: string; professional_title: string | null; bio: string | null; location: string | null; skills: CatalogItem[] };
  can_decide: boolean;
}
export interface MyProposal extends Proposal {
  project: { id: number; title: string; pricing_type: PricingType; status: ProjectStatus };
  can_withdraw: boolean;
}
export interface ProposalPayload { amount: string; cover_letter: string; estimated_days: number; estimated_hours?: string | null }
export interface Results<T> { results: T[] }
export interface ProjectPage extends Results<Project> { page: number; page_size: number; total: number }
export interface Review {
  id: number; project: { id: number; title: string }; reviewer: { id: number; name: string };
  rating: number; feedback: string | null; created_at: string;
}
export interface Reputation {
  rating: { average: number | null; count: number }; reviews: Review[];
  completed_as_freelancer: number; completed_as_client: number;
}
export interface PortfolioItem { id: number; title: string; description: string | null; url: string | null; created_at: string }
export interface Certificate { id: number; title: string; issuer: string | null; issue_date: string | null; url: string | null; created_at: string }
export interface PublicProfile extends Reputation {
  first_name: string; last_name: string; professional_title: string | null;
  bio: string | null; location: string | null; skills: CatalogItem[];
  portfolio: PortfolioItem[]; certificates: Certificate[];
}
export interface Profile extends PublicProfile { email: string }
export interface ProfilePayload {
  first_name: string; last_name: string; professional_title: string;
  bio: string; location: string; skill_ids: number[];
}
export interface WorkspaceSummary {
  project_id: number; title: string; status: ProjectStatus; my_role: "client" | "freelancer";
  other_party: string; agreed_amount: string; pricing_type: PricingType; unread_messages: number;
}
export interface Submission {
  id: number; version: number; description: string; result_url: string;
  status: "Pending Review" | "Approved" | "Revision Requested";
  submitted_at: string; reviewed_at: string | null; review_note: string | null;
}
export interface ProjectWorkspace {
  project: Project; client: { id: number; name: string };
  freelancer: { id: number; name: string; professional_title: string | null };
  agreement: { pricing_type: PricingType; amount: string; estimated_days: number; estimated_hours: string | null };
  status: ProjectStatus; my_role: "client" | "freelancer"; unread_messages: number;
  actions: ("send_message" | "submit_work" | "approve" | "request_revision" | "review")[];
  submissions: Submission[];
}
export interface ProjectMessage {
  id: number; body: string; sender: { id: number; name: string }; is_mine: boolean;
  sent_at: string; read_at: string | null;
}
export interface ProjectReviews extends Results<Review> { my_review: Review | null; can_review: boolean }
export interface UnreadMessages { total: number; projects: { project_id: number; unread: number }[] }
export interface SearchSuggestions {
  projects: { id: number; title: string }[]; skills: CatalogItem[]; categories: CatalogItem[];
}
export type NotificationKind = "proposal_received" | "proposal_accepted" | "proposal_rejected" | "message_received" | "work_submitted" | "revision_requested" | "project_completed" | "review_received";
export interface AppNotification {
  id: number; kind: NotificationKind; title: string; project: { id: number; title: string | null } | null;
  created_at: string; read_at: string | null;
}
export interface NotificationList extends Results<AppNotification> { unread_count: number }
