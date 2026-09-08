import { AccountStatus, IUser } from '../models/user.model.js';
import { VerificationLifecycleStatus } from '../models/driverProfile.model.js';

export type AccountAccessSubject = Pick<IUser, 'isVerified' | 'accountStatus'>;

export const isAccountActive = (user: AccountAccessSubject): boolean =>
  user.isVerified && user.accountStatus === AccountStatus.ACTIVE;

export const canOfferRides = (
  user: AccountAccessSubject,
  driverVerificationStatus?: VerificationLifecycleStatus
): boolean =>
  isAccountActive(user) && driverVerificationStatus === VerificationLifecycleStatus.VERIFIED;
