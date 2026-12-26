import type {
  HelpdeskCategory,
  HelpdeskPriority,
  HelpdeskStatus,
} from '../../common/enums/helpdesk.enum.js';

export type HelpdeskTicketDomain = {
  id: string;
  ticketNumber: string;
  flatId: string;
  wing: string;
  flatNumber: string;
  raisedByUserId: string;
  category: HelpdeskCategory;
  priority: HelpdeskPriority;
  status: HelpdeskStatus;
  title: string;
  description: string;
  issuePhotoKey: string | null;
  assignedToName: string | null;
  assignedByUserId: string | null;
  resolutionNote: string | null;
  resolutionPhotoKey: string | null;
  resolvedAt: Date | null;
  rating: number | null;
  ratingComment: string | null;
  ratedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type HelpdeskTicketDto = {
  id: string;
  ticketNumber: string;
  flatId: string;
  wing: string;
  flatNumber: string;
  category: HelpdeskCategory;
  priority: HelpdeskPriority;
  status: HelpdeskStatus;
  title: string;
  description: string;
  hasIssuePhoto: boolean;
  hasResolutionPhoto: boolean;
  assignedToName: string | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  rating: number | null;
  ratingComment: string | null;
  ratedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateTicketInput = {
  ticketNumber: string;
  flatId: string;
  raisedByUserId: string;
  category: HelpdeskCategory;
  priority: HelpdeskPriority;
  title: string;
  description: string;
  issuePhotoKey: string | null;
};

export type TicketListFilter = {
  flatId?: string;
  status?: HelpdeskStatus;
  category?: HelpdeskCategory;
};

export type TicketPatch = {
  status?: HelpdeskStatus;
  assignedToName?: string | null;
  assignedByUserId?: string | null;
  resolutionNote?: string | null;
  resolutionPhotoKey?: string | null;
  resolvedAt?: Date | null;
  rating?: number | null;
  ratingComment?: string | null;
  ratedAt?: Date | null;
};
