import type { SystemUser } from '../../types';

export interface StaffForm {
  username: string;
  email: string;
  nama_lengkap: string;
  role: SystemUser['role'];
  password: string;
}
