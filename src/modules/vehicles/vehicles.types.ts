import { VehicleType } from '../../common/enums/vehicle-type.enum.js';

export type VehicleDomain = {
  id: string;
  flatId: string;
  wing: string;
  flatNumber: string;
  plateNumber: string;
  displayPlate: string;
  vehicleType: VehicleType;
  makeModel: string | null;
  stickerNumber: string | null;
  isActive: boolean;
  createdAt: Date;
};

export type CreateVehicleInput = {
  flatId: string;
  plateNumber: string;
  displayPlate: string;
  vehicleType: VehicleType;
  makeModel?: string;
  stickerNumber?: string;
};

export type UpdateVehicleInput = Partial<
  Omit<CreateVehicleInput, 'flatId'> & { isActive: boolean }
> & { stickerNumber?: string | null };

export type VehicleDto = {
  id: string;
  displayPlate: string;
  vehicleType: VehicleType;
  makeModel: string | null;
  stickerNumber: string | null;
  wing?: string;
  flatNumber?: string;
  flatId?: string;
  plateNumber?: string;
  isActive?: boolean;
  createdAt?: string;
};
