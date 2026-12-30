export enum InviteResidentType {
  OWNER = 'OWNER',
  TENANT = 'TENANT',
}

export enum RegistrationResidentType {
  OWNER = 'OWNER',
  TENANT = 'TENANT',
  FAMILY_MEMBER = 'FAMILY_MEMBER',
}

export enum RegistrationRequestStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export enum ActivationMode {
  FLAT_INVITE = 'FLAT_INVITE',
  FAMILY_JOIN = 'FAMILY_JOIN',
}

export enum StructurePattern {
  FLOOR_UNIT = 'FLOOR_UNIT',
  SEQUENTIAL = 'SEQUENTIAL',
}

export enum ReviewDecision {
  APPROVE = 'APPROVE',
  REJECT = 'REJECT',
}
