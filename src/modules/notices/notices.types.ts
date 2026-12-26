import { NoticeCategory } from '../../common/enums/notice-category.enum.js';

export type NoticeRecord = {
  id: string;
  title: string;
  body: string;
  category: NoticeCategory;
  isPinned: boolean;
  createdAt: Date;
};

export type NoticeDomain = NoticeRecord & {
  hasRead: boolean;
  /** Distinct flats that read the notice; null when not loaded. */
  readCount: number | null;
  totalFlats: number | null;
};

export type CreateNoticeInput = {
  title: string;
  body: string;
  category: NoticeCategory;
  isPinned: boolean;
  createdByUserId: string;
};

export type NoticeDto = {
  id: string;
  title: string;
  body: string;
  category: NoticeCategory;
  isPinned: boolean;
  createdAt: string;
  hasRead: boolean;
  readCount?: number;
  totalFlats?: number;
};

export type NoticeReadDto = {
  noticeId: string;
  hasRead: true;
  readAt: string;
};
