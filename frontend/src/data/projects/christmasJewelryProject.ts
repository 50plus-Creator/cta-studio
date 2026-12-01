import type { CTAProject } from '../../types/template'
import realEstateProject from './realEstateProject'

const template = structuredClone(realEstateProject)
const name = 'Christmas Jewelry CTA'
const christmasJewelryProject: CTAProject = {
  ...template,
  id: 'christmas-jewelry',
  project: { ...template.project, name },
  brand: {
    ...template.brand,
    name: 'christmas-jewelry',
    displayNames: { ko: 'Christmas Jewelry', en: 'Christmas Jewelry', ja: 'Christmas Jewelry' },
    taglines: { ko: '크리스마스를 위한 주얼리', en: 'Jewelry for Christmas', ja: 'クリスマスのためのジュエリー' },
  },
  content: {
    ko: { headline: '크리스마스를 빛내는 주얼리', message: '소중한 사람을 위한 크리스마스 선물을 만나보세요.', features: [] },
    en: { headline: 'Jewelry for Christmas', message: 'Find a Christmas gift for someone special.', features: [] },
    ja: { headline: 'クリスマスを彩るジュエリー', message: '大切な人へのクリスマスギフトを見つけましょう。', features: [] },
  },
  headlineEyebrow: { ko: 'CHRISTMAS SPECIAL', en: 'CHRISTMAS SPECIAL', ja: 'CHRISTMAS SPECIAL' },
  actions: template.actions.map((action) => action.id === 'visit' ? {
    ...action,
    id: 'purchase',
    actionType: 'purchase',
    icon: { name: 'shopping-bag' },
    target: 'https://shopping.naver.com/',
    content: { ko: { label: '구매하기' }, en: { label: 'Shop Now' }, ja: { label: '購入する' } },
  } : {
    ...action,
    actionType: action.id === 'phone' ? 'phone' : 'kakao',
    target: action.id === 'phone' ? 'tel:01000000000' : 'https://www.kakaocorp.com/',
  }),
  contact: {
    title: { ko: 'CHRISTMAS SPECIAL EVENT', en: 'CHRISTMAS SPECIAL EVENT', ja: 'CHRISTMAS SPECIAL EVENT' },
    description: {
      ko: '소중한 사람을 위한 특별한 크리스마스 선물',
      en: 'A special Christmas gift for someone dear',
      ja: '大切な人への特別なクリスマスギフト',
    },
    qrDestination: 'https://shopping.naver.com/',
  },
  assets: {
    ...template.assets,
    mainAdVideo: { src: '/videos/reboa.mp4' },
    media: { type: 'video', src: '/videos/reboa.mp4', autoplay: true, loop: true, muted: false, volume: 0.15, ctaDisplay: 'hidden' },
  },
  labels: {
    ko: { ...template.labels.ko, qrLabel: '구매 페이지', footerText: '크리스마스 선물로 마음을 전하세요' },
    en: { ...template.labels.en, qrLabel: 'Shop now', footerText: 'Give a Christmas gift' },
    ja: { ...template.labels.ja, qrLabel: '購入ページ', footerText: 'クリスマスギフトに想いを込めて' },
  },
  metadata: {},
}

export default christmasJewelryProject
