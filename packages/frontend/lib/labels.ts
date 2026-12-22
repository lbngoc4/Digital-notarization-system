// Display helpers: turn stored codes into plain-language labels.

const DOC_TYPES: Record<string, string> = {
  PROPERTY_DEED: 'Property deed',
  WILL: 'Will',
  POWER_OF_ATTORNEY: 'Power of attorney',
  BUSINESS_CONTRACT: 'Business contract',
  MARRIAGE_CERTIFICATE: 'Marriage certificate',
  OTHER: 'Other',
  DECLARATION: 'Declaration',
  COMMITMENT: 'Commitment letter',
  APPLICATION: 'Application',
  PERSONAL_PAPER: 'Personal paper',
  // Values saved by earlier builds of the UI
  GIAY_TO_NHA_DAT: 'Property deed',
  DI_CHUC: 'Will',
  GIAY_UY_QUYEN: 'Power of attorney',
  HOP_DONG_KINH_DOANH: 'Business contract',
  GIAY_CHUNG_NHAN_KET_HON: 'Marriage certificate',
  KHAC: 'Other',
};

const normalize = (value: string) =>
  value
    .trim()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_');

/** Accepts codes ("PROPERTY_DEED"), plain names ("Property Deed") and older saved values. */
export function docTypeLabel(value?: string): string {
  if (!value) return '—';
  return DOC_TYPES[normalize(value)] || value;
}
