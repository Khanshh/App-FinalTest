export interface UserBookingItem {
  id: string;
  facilityName: string;
  timeRange: string;
  statusLabel: string;
  statusVariant: 'confirmed' | 'completed' | 'cancelled';
}

export interface AdminUserItem {
  id: string;
  initial: string;
  name: string;
  email: string;
  phone: string;
  meta: string;
  badgeLabel: string;
  badgeVariant: 'owner' | 'customer';
  joinedText: string;
  stats: {
    bookings: string;
    hours: string;
    cancellations: string;
  };
  accountStatus: string;
  ownerApplicationStatus: string;
  recentBookings: UserBookingItem[];
}

export const ADMIN_USERS: AdminUserItem[] = [
  {
    id: 'user-1',
    initial: 'M',
    name: 'Nguyễn Minh',
    email: 'minh.nguyen@mail.com',
    phone: '0912 345 678',
    meta: 'Chủ sân · 34 lượt đặt',
    badgeLabel: 'Chủ sân',
    badgeVariant: 'owner',
    joinedText: 'Khách hàng · Tham gia 18/03/2025',
    stats: { bookings: '34', hours: '52g', cancellations: '2' },
    accountStatus: 'Đang hoạt động',
    ownerApplicationStatus: 'Đã duyệt',
    recentBookings: [
      {
        id: 'bk-1',
        facilityName: 'Tân Bình Arena',
        timeRange: 'Hôm nay · 18:00 – 19:30',
        statusLabel: 'Đã xác nhận',
        statusVariant: 'confirmed',
      },
      {
        id: 'bk-2',
        facilityName: 'Phú Nhuận Sport',
        timeRange: '15/05 · 07:00 – 08:30',
        statusLabel: 'Hoàn thành',
        statusVariant: 'completed',
      },
      {
        id: 'bk-3',
        facilityName: 'Tân Bình Arena',
        timeRange: '17/05 · 19:00 – 20:30',
        statusLabel: 'Đã hủy',
        statusVariant: 'cancelled',
      },
    ],
  },
  {
    id: 'user-2',
    initial: 'H',
    name: 'Trần Hà',
    email: 'ha.tran@mail.com',
    phone: '0938 221 470',
    meta: 'Khách · 8 lượt đặt',
    badgeLabel: 'Khách',
    badgeVariant: 'customer',
    joinedText: 'Khách hàng · Tham gia 02/04/2025',
    stats: { bookings: '8', hours: '12g', cancellations: '0' },
    accountStatus: 'Đang hoạt động',
    ownerApplicationStatus: 'Chưa đăng ký',
    recentBookings: [
      {
        id: 'bk-4',
        facilityName: 'Phú Nhuận Sport',
        timeRange: '14/05 · 19:00 – 20:30',
        statusLabel: 'Hoàn thành',
        statusVariant: 'completed',
      },
    ],
  },
  {
    id: 'user-3',
    initial: 'D',
    name: 'Lê Dũng',
    email: 'dung.le@mail.com',
    phone: '0907 664 112',
    meta: 'Khách · 3 lượt đặt',
    badgeLabel: 'Khách',
    badgeVariant: 'customer',
    joinedText: 'Khách hàng · Tham gia 21/04/2025',
    stats: { bookings: '3', hours: '4.5g', cancellations: '1' },
    accountStatus: 'Đang hoạt động',
    ownerApplicationStatus: 'Chờ duyệt',
    recentBookings: [
      {
        id: 'bk-5',
        facilityName: 'Bình Thạnh Arena',
        timeRange: '12/05 · 17:30 – 19:00',
        statusLabel: 'Đã xác nhận',
        statusVariant: 'confirmed',
      },
    ],
  },
  {
    id: 'user-4',
    initial: 'A',
    name: 'Phạm Anh',
    email: 'anh.pham@mail.com',
    phone: '0918 550 903',
    meta: 'Chủ sân · 21 lượt đặt',
    badgeLabel: 'Khách',
    badgeVariant: 'customer',
    joinedText: 'Khách hàng · Tham gia 05/03/2025',
    stats: { bookings: '21', hours: '31g', cancellations: '1' },
    accountStatus: 'Đang hoạt động',
    ownerApplicationStatus: 'Đã duyệt',
    recentBookings: [
      {
        id: 'bk-6',
        facilityName: 'Thủ Đức Badminton',
        timeRange: '11/05 · 20:00 – 21:30',
        statusLabel: 'Hoàn thành',
        statusVariant: 'completed',
      },
    ],
  },
];
