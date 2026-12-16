export interface ApplicationDocument {
  id: string;
  name: string;
  meta: string;
  viewed: boolean;
}

export interface PendingApplication {
  id: string;
  code: string;
  initial: string;
  name: string;
  facility: string;
  submittedAt: string;
  detailSubmittedAt: string;
  statusLabel: string;
  phone: string;
  email: string;
  reviewer: string;
  facilityName: string;
  facilityAddress: string;
  facilityDescription: string;
  facilityPhotoCount: number;
  documentCount: number;
  documents: ApplicationDocument[];
  conditions: {
    requiredInfo: { label: string; met: boolean };
    operatingHours: { label: string; met: boolean };
    courtPricing: { label: string; met: boolean };
  };
}

export interface ProcessedApplication {
  id: string;
  initial: string;
  name: string;
  meta: string;
  status: 'approved' | 'rejected';
  statusLabel: string;
}

export const PENDING_APPLICATIONS: PendingApplication[] = [
  {
    id: 'app-1',
    code: '#HS-0087',
    initial: 'M',
    name: 'Nguyễn Minh',
    facility: 'Tân Bình Arena · Q.12',
    submittedAt: 'Gửi 09:12 · 12/05',
    detailSubmittedAt: 'Gửi 12/05 09:12',
    statusLabel: 'Chờ duyệt',
    phone: '0912 345 678',
    email: 'minh.nguyen@mail.com',
    reviewer: 'Chưa có',
    facilityName: 'Tân Bình Arena',
    facilityAddress: '145 Trường Chinh, P. Tân Hưng Thuận, Q.12',
    facilityDescription: 'Sân cầu lông trong nhà, 6 sân thảm Yonex.',
    facilityPhotoCount: 2,
    documentCount: 3,
    documents: [
      { id: 'doc-1', name: 'CCCD · Mặt trước', meta: 'JPG · 1.2 MB', viewed: true },
      { id: 'doc-2', name: 'CCCD · Mặt sau', meta: 'JPG · 1.1 MB', viewed: true },
      { id: 'doc-3', name: 'Giấy phép kinh doanh', meta: 'PDF · 840 KB', viewed: false },
    ],
    conditions: {
      requiredInfo: { label: 'Đã đủ', met: true },
      operatingHours: { label: 'Chưa thiết lập', met: false },
      courtPricing: { label: 'Chưa có', met: false },
    },
  },
  {
    id: 'app-2',
    code: '#HS-0086',
    initial: 'H',
    name: 'Trần Hà',
    facility: 'Phú Nhuận Sport · P.9',
    submittedAt: 'Gửi 18:40 · 11/05',
    detailSubmittedAt: 'Gửi 11/05 18:40',
    statusLabel: 'Chờ duyệt',
    phone: '0908 234 567',
    email: 'ha.tran@mail.com',
    reviewer: 'Chưa có',
    facilityName: 'Phú Nhuận Sport',
    facilityAddress: '82 Phan Đăng Lưu, P. 9, Q. Phú Nhuận',
    facilityDescription: 'Sân cầu lông trong nhà, 4 sân tiêu chuẩn.',
    facilityPhotoCount: 2,
    documentCount: 3,
    documents: [
      { id: 'doc-1', name: 'CCCD · Mặt trước', meta: 'JPG · 1.2 MB', viewed: true },
      { id: 'doc-2', name: 'CCCD · Mặt sau', meta: 'JPG · 1.1 MB', viewed: true },
      { id: 'doc-3', name: 'Giấy phép kinh doanh', meta: 'PDF · 840 KB', viewed: false },
    ],
    conditions: {
      requiredInfo: { label: 'Đã đủ', met: true },
      operatingHours: { label: 'Chưa thiết lập', met: false },
      courtPricing: { label: 'Chưa có', met: false },
    },
  },
  {
    id: 'app-3',
    code: '#HS-0085',
    initial: 'D',
    name: 'Lê Dũng',
    facility: 'Bình Thạnh Arena · Q.BT',
    submittedAt: 'Gửi 07:05 · 10/05',
    detailSubmittedAt: 'Gửi 10/05 07:05',
    statusLabel: 'Chờ duyệt',
    phone: '0933 876 543',
    email: 'dung.le@mail.com',
    reviewer: 'Chưa có',
    facilityName: 'Bình Thạnh Arena',
    facilityAddress: '210 Xô Viết Nghệ Tĩnh, P. 21, Q. Bình Thạnh',
    facilityDescription: 'Sân cầu lông có mái che, 8 sân thảm.',
    facilityPhotoCount: 2,
    documentCount: 3,
    documents: [
      { id: 'doc-1', name: 'CCCD · Mặt trước', meta: 'JPG · 1.2 MB', viewed: true },
      { id: 'doc-2', name: 'CCCD · Mặt sau', meta: 'JPG · 1.1 MB', viewed: true },
      { id: 'doc-3', name: 'Giấy phép kinh doanh', meta: 'PDF · 840 KB', viewed: false },
    ],
    conditions: {
      requiredInfo: { label: 'Đã đủ', met: true },
      operatingHours: { label: 'Chưa thiết lập', met: false },
      courtPricing: { label: 'Chưa có', met: false },
    },
  },
];

export const PROCESSED_APPLICATIONS: ProcessedApplication[] = [
  {
    id: 'done-1',
    initial: 'P',
    name: 'Phạm Anh',
    meta: 'Đã duyệt · Admin 01 · 11/05 16:20',
    status: 'approved',
    statusLabel: 'Đã duyệt',
  },
  {
    id: 'done-2',
    initial: 'V',
    name: 'Vũ Khánh',
    meta: 'Từ chối · Thiếu thông tin cơ sở',
    status: 'rejected',
    statusLabel: 'Từ chối',
  },
];
