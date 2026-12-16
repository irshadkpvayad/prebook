import type {
  ContentSettings,
  PaymentSettings,
  PricingSettings,
  SiteSettings,
} from '../types';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'irshadvayad01@gmail.com';

export const DEFAULT_PRICING: PricingSettings = {
  regularPrice: 300,
  prebookPrice: 250,
  postalCharge: 60,
  maxCopies: 20,
  enableOnlinePayment: true,
  enableOfflinePayment: true,
  enablePostalDelivery: true,
  enableDirectPickup: true,
  prebookingOpen: true,
  closedMessage:
    'Al-HUDA Pre-booking is currently closed. Please contact the Darul Huda Students Union office for enquiries.',
  askDarulHudaStudent: true,
  requireCampusSelection: true,
  requireAdmissionNumber: true,
  requireDepartmentSelection: true,
  requireClassSelection: true,
  formFields: {
    fullName: {
      enabled: true,
      required: true,
      label: 'Full Name',
      placeholder: 'Enter your full name',
    },
    place: {
      enabled: true,
      required: true,
      label: 'Place (City/Town)',
      placeholder: 'e.g. Chemmad, Tirurangadi',
    },
    phone: {
      enabled: true,
      required: true,
      label: 'Phone (Mobile Number)',
      placeholder: '10-digit mobile number',
    },
    phone2: {
      enabled: true,
      required: false,
      label: 'Phone 2 (Optional)',
      placeholder: 'Alternate mobile number',
    },
    address: {
      enabled: true,
      required: true,
      label: 'Address',
      placeholder: 'House name, Street, Landmark etc.',
    },
    postOffice: {
      enabled: true,
      required: true,
      label: 'Post Office (PO Name)',
      placeholder: 'e.g. Tirurangadi PO',
    },
    pinCode: {
      enabled: true,
      required: true,
      label: 'Pin Code',
      placeholder: '6-digit PIN code',
    },
  },
};

export const DEFAULT_CONTENT: ContentSettings = {
  wizardTitle: 'Al-HUDA Pre-booking',
  welcomeTitle: 'Welcome',
  welcomeTitleMl: 'സ്വാഗതം',
  welcomeSubtitle: 'Please read the instructions carefully before proceeding',
  welcomeSubtitleMl: 'തുടരുന്നതിന് മുമ്പ് നിർദ്ദേശങ്ങൾ ശ്രദ്ധാപൂർവ്വം വായിക്കുക',
  regularPriceLabel: 'Price per copy',
  prebookPriceLabel: 'Pre-Booking per copy',
  prebookOfferBadge: 'Pre-booking offer',
  instructions: [
    {
      id: 'inst-1',
      textMl: 'വ്യക്തിഗത വിവരങ്ങൾ കൃത്യമായി രേഖപ്പെടുത്തുക.',
      textEn: '',
      type: 'text',
    },
    {
      id: 'inst-2',
      textMl: 'പ്രീ ബുക്ക് ചെയ്യാൻ ആഗ്രഹിക്കുന്ന കോപ്പികളുടെ എണ്ണം തിരഞ്ഞെടുക്കുക.',
      textEn: '',
      type: 'text',
    },
    {
      id: 'inst-3',
      textMl:
        'കോപ്പികളുടെ എണ്ണം നൽകിയ ശേഷം ലഭിക്കുന്ന QR കോഡ് സ്കാൻ ചെയ്ത് ഓൺലൈൻ വഴിയോ, കോപ്പികൾ അൽ ഹുദാ സ്റ്റാളിലോ ദാറുൽ ഹുദാ വിദ്യാർത്ഥി സംഘടനയുടെ ഓഫീസിലോ വന്ന് നേരിട്ട് സ്വീകരിക്കുന്ന സമയത്തോ പണം അടക്കാം.',
      textEn: '',
      type: 'text',
    },
    {
      id: 'inst-4',
      textMl: 'അൽ ഹുദ വാട്സ് ആപ്പ് ഗ്രൂപ്പിൽ ജോയിൻ ചെയ്യാൻ :',
      textEn: '',
      type: 'whatsapp',
    },
    {
      id: 'inst-5',
      textMl: 'കൂടുതൽ വിവരങ്ങൾക്ക് :',
      textEn: '',
      type: 'phones',
    },
  ],
  whatsappGroupUrl: '',
  whatsappGroupLabel: 'Join WhatsApp Group',
  contactPhones: ['+91 9544568133', '+91 77366 87172'],
  postalDeliveryDescription: 'Delivered to your address via Post',
  directPickupDescription: 'Collect from Al-HUDA stall / Students Union office',
  offlineInfoEn:
    'Payments are accepted directly at the Al Huda Stall or the Darul Huda Students Union Office. You may also pay in person when you receive your copies.',
  offlineInfoMl:
    'പേയ്മെന്റ് അൽ ഹുദാ സ്റ്റാളിലോ ദാറുൽ ഹുദാ വിദ്യാർത്ഥി സംഘടനയുടെ ഓഫീസിലോ നേരിട്ട് സ്വീകരിക്കുന്നതാണ്. കോപ്പികൾ സ്വീകരിക്കുന്ന സമയത്തും നേരിട്ട് പണം അടക്കാവുന്നതാണ്.',
  offlineNoticeText:
    'Please hand over the total amount of Rs {amount} to the Al Huda stall, the office or the designated collection agent.',
  importantNotice:
    'Important: After making the payment, please take a screenshot and send it to our official WhatsApp number for verification.',
  importantNoticeMl:
    'പ്രധാന അറിയിപ്പ്: പേയ്‌മെന്റ് നടത്തിയ ശേഷം സ്ക്രീൻഷോട്ട് എടുത്ത് വെരിഫിക്കേഷനായി ഞങ്ങളുടെ ഔദ്യോഗിക വാട്സ്ആപ്പ് നമ്പറിലേക്ക് അയക്കുക.',
  studentQuestionEn:
    'Are you currently studying in Darul Huda Islamic University?',
  studentQuestionMl:
    'നിങ്ങൾ ദാറുൽ ഹുദാ ഇസ്ലാമിക് യൂണിവേഴ്സിറ്റിയിലെ വിദ്യാർത്ഥിയാണോ?',
  studentYesLabel: 'Yes',
  studentYesLabelMl: 'അതെ',
  studentNoLabel: 'No',
  studentNoLabelMl: 'അല്ല',
  campusSelectLabel: 'Select your Campus',
  campusSelectLabelMl: 'നിങ്ങളുടെ ക്യാമ്പസ് തിരഞ്ഞെടുക്കുക',
  campusSelectPlaceholder: 'Search and choose your campus...',
  admissionNumberLabel: 'Admission Number',
  admissionNumberLabelMl: 'അഡ്മിഷൻ നമ്പർ',
  admissionNumberPlaceholder: 'Enter your admission number',
  enrollmentNumberLabel: 'Enrollment Number',
  enrollmentNumberLabelMl: 'എൻറോൾമെന്റ് നമ്പർ',
  enrollmentNumberPlaceholder: 'Enter your enrollment number',
  departmentSelectLabel: 'Select your Department',
  departmentSelectLabelMl: 'നിങ്ങളുടെ ഡിപ്പാർട്ട്മെന്റ് തിരഞ്ഞെടുക്കുക',
  departmentSelectPlaceholder: 'Search and choose your department...',
  classSelectLabel: 'Select your Class',
  classSelectLabelMl: 'നിങ്ങളുടെ ക്ലാസ് തിരഞ്ഞെടുക്കുക',
  classSelectPlaceholder: 'Search and choose your class...',
  buttonLabels: {
    back: 'Back',
    continue: 'Continue',
    confirm: 'Confirm Booking',
    shareScreenshot: 'Share Payment Screenshot',
    downloadReceipt: 'Download receipt',
  },
};

export const DEFAULT_SAMPLE_CAMPUSES: Array<{
  name: string;
  nameMl: string;
  active: boolean;
  order: number;
}> = [
  {
    name: 'Darul Huda Main Campus, Chemmad (Sample)',
    nameMl: 'ദാറുൽ ഹുദാ മെയിൻ ക്യാമ്പസ്, ചെമ്മാട് (സാമ്പിൾ)',
    active: true,
    order: 0,
  },
  {
    name: 'Hidaya Campus (Sample)',
    nameMl: 'ഹിദായ ക്യാമ്പസ് (സാമ്പിൾ)',
    active: true,
    order: 1,
  },
  {
    name: "Women's Campus (Sample)",
    nameMl: 'വിമൻസ് ക്യാമ്പസ് (സാമ്പിൾ)',
    active: true,
    order: 2,
  },
  {
    name: 'Off Campus (Sample)',
    nameMl: 'ഓഫ് ക്യാമ്പസ് (സാമ്പിൾ)',
    active: true,
    order: 3,
  },
];

export const DEFAULT_PAYMENT: PaymentSettings = {
  qrImageUrl: '',
  upiId: 'alhuda@sbi',
  upiName: 'Al-HUDA Darul Huda Students Union',
  whatsappNumber: '919544568133',
  whatsappMessageTemplate:
    'Assalamu Alaikum,\nI have completed the payment for Al-HUDA Pre-booking.\n\nBooking ID: {bookingId}\nName: {fullName}\nCopies: {copies}\nTotal Amount: Rs {amount}\n\nPlease find the payment screenshot attached.',
  onlineGatewayMode: 'auto',
};

export const DEFAULT_SITE: SiteSettings = {
  brandName: 'Darul Huda Students Union',
  brandSubtitle: 'STUDENTS UNION',
  logoUrl: '',
  footerDescription:
    'Darul Huda Students Union — fostering academic scholarship, literature, cultural heritage, and student welfare.',
  navLinks: [
    { label: 'Home', href: '/' },
    { label: 'Core', href: '/#core' },
    { label: 'Subwings', href: '/#subwings' },
    { label: 'Contact Us', href: '/#contact' },
  ],
  joinUsLabel: 'Pre-book Now',
  joinUsUrl: '/',
  footerNavLinks: [
    { label: 'Home', href: '/' },
    { label: 'Core Committee', href: '/#core' },
    { label: 'Sub Wings', href: '/#subwings' },
    { label: 'Contact', href: '/#contact' },
  ],
  footerResourceLinks: [
    { label: 'Blog', href: '/#blog' },
    { label: 'Events', href: '/#events' },
    { label: 'Gallery', href: '/#gallery' },
    { label: 'Pre-book', href: '/' },
  ],
  contactAddress: 'Campus Office, Students Union Building (Edit in Admin)',
  contactEmail: 'contact@darulhudastudentsunion.org',
  contactPhone: '+91 00000 00000',
  socialLinks: {
    instagram: 'https://instagram.com',
    facebook: 'https://facebook.com',
    youtube: 'https://youtube.com',
  },
  themeColors: {
    lightBg: '#FFFBF5',
    lightBgTop: '#FFF4E0',
    lightCard: '#FFFFFF',
    lightBorder: '#EADFC8',
    lightHeading: '#1E1B4B',
    lightSecondaryText: '#5B5780',
    lightAccent: '#D97706',
    lightAccentHover: '#B45309',
    lightSecondaryAccent: '#7C1D3F',
    darkBg: '#0F0B24',
    darkCard: '#1A1538',
    darkBorder: '#2E2756',
    darkAccent: '#F59E0B',
    darkSecondaryAccent: '#FB7185',
  },
  copyrightText: '© 2026 Darul Huda Students Union. All rights reserved.',
  madeWithLoveText: 'Media Wing',
};
