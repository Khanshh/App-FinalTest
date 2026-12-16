export interface OwnerFacility {
  id: string;
  name: string;
  address: string;
  originLabel: string;
  visibilityLabel: string;
  visible: boolean;
}

export interface OwnerItem {
  id: string;
  initial: string;
  name: string;
  facilityCount: number;
  phone: string;
  email: string;
  ownerSince: string;
  approvedBy: string;
  facilities: OwnerFacility[];
}

export const OWNERS: OwnerItem[] = [
  {
    id: 'owner-1',
    initial: 'M',
    name: 'Nguyễn Minh',
    facilityCount: 2,
    phone: '0912 345 678',
    email: 'minh.nguyen@mail.com',
    ownerSince: 'Chủ sân từ 12/05/2025 · 2 cơ sở',
    approvedBy: 'Admin 01 · 12/05',
    facilities: [
      {
        id: 'fac-1',
        name: 'Tân Bình Arena',
        address: '145 Trường Chinh, P. Tân Hưng Thuận, Q.12',
        originLabel: 'Ban đầu',
        visibilityLabel: 'Đang hiển thị',
        visible: true,
      },
      {
        id: 'fac-2',
        name: 'Tân Bình Arena 2',
        address: '22 Cộng Hòa, P.4, Q. Tân Bình',
        originLabel: 'Tự thêm',
        visibilityLabel: 'Chưa đủ điều kiện',
        visible: false,
      },
    ],
  },
  {
    id: 'owner-2',
    initial: 'H',
    name: 'Trần Hà',
    facilityCount: 1,
    phone: '0938 221 470',
    email: 'ha.tran@mail.com',
    ownerSince: 'Chủ sân từ 08/05/2025 · 1 cơ sở',
    approvedBy: 'Admin 01 · 08/05',
    facilities: [
      {
        id: 'fac-3',
        name: 'Phú Nhuận Sport',
        address: '82 Phan Đăng Lưu, P.9, Q. Phú Nhuận',
        originLabel: 'Ban đầu',
        visibilityLabel: 'Đang hiển thị',
        visible: true,
      },
    ],
  },
  {
    id: 'owner-3',
    initial: 'D',
    name: 'Lê Dũng',
    facilityCount: 2,
    phone: '0907 664 112',
    email: 'dung.le@mail.com',
    ownerSince: 'Chủ sân từ 03/05/2025 · 2 cơ sở',
    approvedBy: 'Admin 02 · 03/05',
    facilities: [
      {
        id: 'fac-4',
        name: 'Bình Thạnh Arena',
        address: '210 Xô Viết Nghệ Tĩnh, P.21, Q. Bình Thạnh',
        originLabel: 'Ban đầu',
        visibilityLabel: 'Đang hiển thị',
        visible: true,
      },
      {
        id: 'fac-5',
        name: 'Bình Thạnh Arena 2',
        address: '15 D2, P.25, Q. Bình Thạnh',
        originLabel: 'Tự thêm',
        visibilityLabel: 'Đang hiển thị',
        visible: true,
      },
    ],
  },
  {
    id: 'owner-4',
    initial: 'A',
    name: 'Phạm Anh',
    facilityCount: 1,
    phone: '0918 550 903',
    email: 'anh.pham@mail.com',
    ownerSince: 'Chủ sân từ 11/05/2025 · 1 cơ sở',
    approvedBy: 'Admin 01 · 11/05',
    facilities: [
      {
        id: 'fac-6',
        name: 'Thủ Đức Badminton',
        address: '48 Võ Văn Ngân, P. Bình Thọ, TP. Thủ Đức',
        originLabel: 'Ban đầu',
        visibilityLabel: 'Chưa đủ điều kiện',
        visible: false,
      },
    ],
  },
];
