export type PollOptionRecord = {
  id: string;
  label: string;
  sortOrder: number;
};

export type PollRecord = {
  id: string;
  question: string;
  description: string | null;
  closesAt: Date;
  createdAt: Date;
  options: PollOptionRecord[];
};

export type CreatePollInput = {
  question: string;
  description: string | null;
  closesAt: Date;
  createdByUserId: string;
  optionLabels: string[];
};

export type CreateVoteInput = {
  pollId: string;
  optionId: string;
  flatId: string;
  votedByUserId: string;
};

export type PollOptionDomain = PollOptionRecord & { voteCount: number };

export type PollDomain = Omit<PollRecord, 'options'> & {
  options: PollOptionDomain[];
  totalVotes: number;
  isClosed: boolean;
  /** Flat-level ballot only; the voting resident is never projected. */
  myFlatVotedOptionId: string | null;
};

export type PollOptionDto = {
  id: string;
  label: string;
  sortOrder: number;
  voteCount: number;
};

export type PollDto = {
  id: string;
  question: string;
  description?: string;
  closesAt: string;
  createdAt: string;
  isClosed: boolean;
  totalVotes: number;
  myFlatVotedOptionId: string | null;
  options: PollOptionDto[];
};
