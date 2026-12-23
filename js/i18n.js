// SEE Color Studio · Thai / English (〶008 ข้อ 9).
// The app is written in Thai. In English mode every Thai text that reaches the page (text, placeholder,
// aria-label, title, alt) is swapped through this dictionary as it appears, so app code stays as it is.
// Missing a translation? Open the app in English and run  __i18nMissing  in the console.
import { prefs } from './store.js';
import { FINISHES } from './textures.js';
import { PAINT_GROUPS, TONES, MOODS } from './paint.js';
import { ROOM_CATS, ROOMS } from './rooms.js';
import { LIGHTS, DAY, FIXTURES } from './light.js';
import { MORE, MORE_P } from './i18n-more.js';

export const LANG = prefs.get('lang', 'th') === 'en' ? 'en' : 'th';
export const isEn = LANG === 'en';
export function setLang(l) { prefs.set('lang', l === 'en' ? 'en' : 'th'); location.reload(); }

const D = new Map(Object.entries({
  // ---- navigation, screens, common buttons ----
  'หน้าแรก': 'Home', 'พัดสี': 'Fan deck', 'จับคู่สี': 'Colour match', 'เปลี่ยนสีภาพ': 'Paint a photo', 'โปรเจกต์': 'Projects',
  'โปรเจกต์ของฉัน': 'My projects', 'คำนวณปริมาณสี': 'Paint calculator', 'ภาพห้องพร้อมทาสี': 'Ready-to-paint photos',
  'ติดต่อเรา': 'Contact us', 'เพิ่มเติม': 'More', 'เมนูหลัก': 'Main menu', 'เมนูเพิ่มเติม': 'More', 'ย้อนกลับ': 'Undo',
  'ทำซ้ำ': 'Redo', 'บันทึก': 'Save', 'แชร์': 'Share', 'ลบ': 'Delete', 'ยกเลิก': 'Cancel', 'เข้าใจแล้ว': 'Got it',
  'ทั้งหมด': 'All', 'เครื่องมือ': 'Tools', 'เปิดเว็บ': 'Open website', 'อีเมล': 'Email', 'เว็บไซต์': 'Website',
  'แชต LINE': 'Chat on LINE', 'สั่งซื้อ': 'Order', 'คัดลอกแล้ว': 'Copied', 'ลบแล้ว': 'Deleted',
  'ภาษา': 'Language',

  // ---- home ----
  'SEE Jorakay · สีจระเข้': 'SEE Jorakay', 'ลองทาสีบ้านคุณ': 'Paint your home', 'ก่อนทาจริง': 'before you paint',
  'ถ่ายรูปห้องหรือบ้าน แตะผนัง แล้วเลือกเฉดจากพัดสี': 'Take a photo of a room or house, tap a wall, and pick a shade from the fan deck',
  'เริ่มเปลี่ยนสีภาพ': 'Start painting a photo', 'ภาพห้องพร้อมทาสี · เลือกหมวด': 'Ready-to-paint photos · choose a category',
  'ภาพทุกภาพแบ่งผนังไว้แล้ว แตะผนังครั้งเดียว สีหรือลายจะลงเต็มผนังพอดีขอบ ไม่เลอะส่วนอื่น': 'Every photo has its walls marked out. One tap fills the whole wall up to its edges, without spilling elsewhere.',
  'ภาพถ่ายจาก Unsplash ใช้ได้ฟรีตามสัญญาอนุญาต Unsplash · ชื่อช่างภาพอยู่ในหน้ารายละเอียดของแต่ละภาพ': 'Photos from Unsplash are free under the Unsplash License · photographer credits are on each photo',
  'ส่องสีที่ชอบ ได้ 5 เฉดใกล้สุด': 'Point at a colour, get the 5 closest shades', 'จับคู่สีจากกล้อง': 'Match a colour with the camera',
  'เปิดดูทุกเฉด': 'Browse every shade', 'กี่ลิตร กี่ถัง': 'How many litres and cans', 'ปรึกษาเรื่องสีกับเรา': 'Talk to us about colour',
  'โทร · LINE · Facebook · Instagram · หาร้าน': 'Call · LINE · Facebook · Instagram · Find a store',
  'ชุดสีแนะนำ': 'Suggested palettes', 'ชุดสี': 'Palettes', 'ลองชุดนี้ในภาพ': 'Try this palette on a photo', 'ใช้สีชุดนี้ทาภาพ': 'Paint a photo with this palette',
  'ดินเผาร่วมสมัย': 'Modern terracotta', 'ทะเลยามเช้า': 'Morning sea', 'ธรรมชาติสงบ': 'Calm nature', 'พาสเทลห้องนอน': 'Bedroom pastels',
  'มินิมอลอบอุ่น': 'Warm minimal', 'หน้าบ้านโมเดิร์น': 'Modern facade',

  // ---- fan deck ----
  'ค้นหารหัสสี ชื่อสี หรือรุ่นสี เช่น 1002-Y50R': 'Search a colour code, name or product, e.g. 1002-Y50R', 'ค้นหารหัสหรือชื่อสี': 'Search a code or colour name',
  'เลือกพัดสี': 'Choose a fan deck', 'กลุ่มสี': 'Colour family', 'ทุกกลุ่มสี': 'All families', 'รุ่นสี': 'Product',
  'ขาว': 'White', 'เทา': 'Grey', 'ดำ': 'Black', 'ฟ้า/น้ำเงิน': 'Blue', 'เขียว': 'Green', 'เหลือง/ส้ม': 'Yellow / orange',
  'แดง/ชมพู': 'Red / pink', 'ม่วง': 'Purple', 'น้ำตาล/เบจ': 'Brown / beige', 'ทอง/เมทัลลิค': 'Gold / metallic', 'สีขาว': 'White',
  'มาตรฐานสากล': 'International standard', 'เทียบยี่ห้ออื่น': 'Other brands', 'อื่น ๆ': 'Other',
  'TOA Color World (รุ่นเดิม)': 'TOA Color World (previous edition)', 'TOA รุ่นเดิม': 'TOA (previous)', 'สีใหม่ใน NCS 2050': 'New in NCS 2050',
  'ภายใน': 'Interior', 'ภายนอก': 'Exterior', 'ภายใน · ภายนอก': 'Interior · Exterior', 'ภายใน / ภายนอก': 'Interior / Exterior',
  'แตะสีเพื่อดูเฉด SEE ที่ใกล้ที่สุด': 'tap a colour to see the nearest SEE shade', 'เทียบ NCS และ TOA ได้': 'compare with NCS and TOA',
  'ไม่พบสีที่ค้นหา ลองพิมพ์รหัสบางส่วน เช่น Y50R หรือ EXT': 'No colour found. Try part of a code, e.g. Y50R or EXT',
  'ค้นจากพัดสี': 'Search the fan decks', 'ไม่เลือก = ค้นทุกพัดสี': 'None selected = search every deck',

  // ---- colour detail ----
  'บันทึกสีนี้': 'Save this colour', 'ลองทาในภาพ': 'Try on a photo', 'สีข้างเคียง': 'Analogous', 'สีตัดกัน': 'Complementary',
  'สามเส้า': 'Triadic', 'โทนเดียวกัน อ่อน-เข้ม': 'Same hue, light to dark', 'เฉด SEE Jorakay ใกล้เคียง': 'Similar SEE Jorakay shades',
  'เฉด SEE Jorakay ที่ใกล้ที่สุด': 'Nearest SEE Jorakay shades', 'เทียบรหัสมาตรฐาน / ยี่ห้ออื่น': 'Standard codes / other brands',
  'ค่าสะท้อนแสง': 'Light reflectance', 'ตำแหน่งในพัดสี': 'Position in the fan deck', 'ค่าสีจากเว็บไซต์ TOA': 'Values from the TOA website',
  'ค่าสีตามมาตรฐาน NCS': 'NCS standard values', 'ค่าสีประมาณจากภาพบนเว็บไซต์': 'Values estimated from website images',
  'CMYK คำนวณโดยประมาณ ไม่ใช่ค่าสำหรับงานพิมพ์': 'CMYK is approximate, not for print',
  'สีนี้มีผิวสัมผัส/ลวดลาย ค่าสีเป็นค่าเฉลี่ยโดยประมาณ': 'This colour has a texture; the value is an approximate average',
  'เหมือนมาก': 'Near identical', 'ใกล้มาก': 'Very close', 'ใกล้เคียง': 'Close', 'พอใช้': 'Fair', 'ต่างชัดเจน': 'Clearly different',

  // ---- colour match (camera) ----
  'ผลจับคู่สี': 'Match result', 'ถ่าย/หยุดภาพ': 'Capture / freeze', 'เลือกรูปจากเครื่อง': 'Choose a photo', 'ตั้งค่าการจับคู่': 'Match settings',
  'ตั้งค่าการจับคู่สี': 'Colour match settings', 'วิธีถ่ายให้สีตรง': 'How to get true colour', 'วิธีถ่ายให้สีตรงกับที่ตาเห็น': 'How to get the colour your eyes see',
  'เทียบกระดาษขาว': 'White-paper balance', 'ความสว่าง': 'Brightness', 'อ่อนลง': 'Lighter', 'เข้มขึ้น': 'Darker',
  'กำลังเปิดกล้อง…': 'Opening camera…', 'ขนาดจุดที่วัด': 'Sample spot size', 'จำนวนเฉดที่แนะนำ': 'Number of suggested shades',
  'ไม่รวมสีผิวสัมผัส/ลวดลาย': 'Exclude textured colours', 'ใช้การตั้งค่านี้': 'Use these settings',
  'เล็ก': 'Small', 'กลาง': 'Medium', 'ใหญ่': 'Large', 'สีที่ส่อง': 'Sampled colour', 'บันทึกผลจับคู่สีแล้ว': 'Match saved',
  'ยังไม่เทียบแสง': 'Not balanced yet', 'เทียบแสงแล้ว': 'Balanced', 'เทียบแสงแล้ว ✓': 'Balanced ✓',
  'เทียบแสงแล้ว ✓ ตอนนี้ส่องสีที่ต้องการได้เลย': 'Balanced ✓ now point at the colour you want',
  'เทียบแสงแล้ว ✓ ตอนนี้แตะที่ผนังหรือสีที่ต้องการ': 'Balanced ✓ now tap the wall or colour you want',
  'เล็งกระดาษขาว…': 'Aim at the white paper…', 'เล็งวงกลมไปที่กระดาษขาว ระบบจะปรับเทียบใน 2 วินาที': 'Aim the circle at the white paper; it balances in 2 seconds',
  'แตะกระดาษขาวในภาพ…': 'Tap the white paper in the photo…', 'แตะที่กระดาษขาวในภาพ': 'Tap the white paper in the photo',
  'กด "เทียบกระดาษขาว" แล้วแตะที่กระดาษในภาพ': 'Press "White-paper balance", then tap the paper in the photo',
  'แตะที่ผนัง แอปจะแก้สีให้แล้วเสนอเฉดที่ใกล้ที่สุด': 'Tap the wall: the app corrects the colour and suggests the nearest shades',
  'แตะบนภาพเพื่อเลือกจุดสีที่ต้องการ': 'Tap the photo to pick the colour',
  'ให้สีตรงขึ้น: กด "เทียบกระดาษขาว" แล้วแตะกระดาษขาวในภาพ จากนั้นแตะผนัง': 'For truer colour: press "White-paper balance", tap the white paper in the photo, then tap the wall',
  'จุดนี้มืดเกินไปสำหรับกระดาษขาว ลองส่องกระดาษขาวในที่สว่างขึ้น': 'Too dark for white paper. Try the paper in brighter light',
  'กระดาษในภาพสว่างจ้าจนเต็ม สีอาจยังคลาดได้ ถ้าเป็นไปได้ถ่ายใหม่ให้กระดาษไม่สว่างจ้า': 'The paper is blown out, so colour may still be off. Retake with the paper less bright if you can',
  'คืนค่าความสว่างเดิมแล้ว': 'Brightness reset', 'ล้างการปรับเทียบแสงแล้ว': 'Balance cleared',
  'กล้องมือถือปรับแสงและแต่งสีเองอัตโนมัติ ผนังสีอ่อนจึงมักออกมาเข้มกว่าจริง แก้ได้ด้วยกระดาษขาวหนึ่งแผ่น': 'Phone cameras adjust exposure and colour by themselves, so light walls often look darker than they are. A sheet of white paper fixes this',
  'วางกระดาษ A4 สีขาวแนบผนังที่จะวัด ให้โดนแสงเดียวกัน': 'Hold a white A4 sheet against the wall, in the same light',
  'ถ่ายรูปให้เห็นทั้งกระดาษและผนัง ไม่ถ่ายส่วนที่เป็นเงาหรือโดนแดดส่องตรง': 'Get both the paper and the wall in frame; avoid shadows and direct sun',
  'ถ้ายังดูเข้มหรืออ่อนกว่าที่ตาเห็น กด − / + ที่ "ความสว่าง" ปรับเพิ่มได้ (แตะคำว่าความสว่างเพื่อคืนค่า)': 'Still darker or lighter than you see? Use − / + by "Brightness" (tap the word to reset)',
  'แสงธรรมชาติตอนกลางวันให้ผลตรงที่สุด · ไฟเหลืองหรือไฟสีทำให้คลาดได้มากแม้เทียบกระดาษแล้ว': 'Daylight gives the truest result · warm or coloured lamps can throw it off even after balancing',
  'ยังไม่ได้อนุญาตใช้กล้อง เปิดสิทธิ์กล้องให้เว็บนี้ หรือกดปุ่มรูปภาพเพื่อเลือกรูปแทน': 'Camera permission not given. Allow the camera for this site, or use the photo button instead',
  'เบราว์เซอร์นี้เปิดกล้องสดไม่ได้ กดปุ่มรูปภาพด้านซ้ายเพื่อถ่ายหรือเลือกรูปแทน': "This browser can't open a live camera. Use the photo button on the left to take or choose a photo",
  'เปิดกล้องไม่ได้ กดปุ่มรูปภาพด้านซ้ายเพื่อถ่ายหรือเลือกรูปแทน': "Couldn't open the camera. Use the photo button on the left to take or choose a photo",

  // ---- paint a photo ----
  'เลือกภาพที่จะทาสี': 'Choose a photo to paint', 'ถ่ายรูป': 'Take a photo', 'เลือกหรือถ่ายรูป': 'Choose or take a photo', 'ภาพใหม่': 'New photo',
  'เคล็ดลับ: ถ่ายตอนกลางวัน แสงสม่ำเสมอ ให้เห็นผนังเต็ม ๆ จะได้ผลสวยที่สุด': 'Tip: shoot in daylight with even light and the whole wall in view for the best result',
  'หรือเลือกภาพตัวอย่างตามหมวด แบ่งผนังไว้แล้ว แตะทีเดียวทั้งผนัง': 'Or pick a sample photo by category: walls are marked, one tap paints a whole wall',
  'แตะเติมสี': 'Fill', 'แปรง': 'Brush', 'ยางลบ': 'Eraser', 'ความกว้างการเติม': 'Fill spread', 'ขนาดแปรง': 'Brush size', 'ก่อน · หลัง': 'Before · After',
  'แตะที่ผนังเพื่อเติมสีที่เลือก': 'Tap a wall to fill the chosen colour', 'แตะที่ผนังเพื่อเติมสี': 'Tap a wall to fill colour',
  'แตะผนังเพื่อเปลี่ยนเป็นสีที่เลือก': 'Tap a wall to change it to the chosen colour', 'แตะผนังเพื่อทาสีเรียบ': 'Tap a wall to paint it smooth',
  'ลากนิ้วเพื่อทาสีเพิ่ม': 'Drag to paint more', 'ลากนิ้วเพื่อลบสีออก': 'Drag to remove paint',
  'พื้นที่เล็กมาก ลองเพิ่ม "ความกว้างการเติม"': 'Very small area. Try more "Fill spread"',
  'สีลามเกินไป? กดย้อนกลับแล้วลด "ความกว้างการเติม"': 'Spilled too far? Undo and lower "Fill spread"',
  'ตรงนี้ไม่ใช่ผนังที่แบ่งไว้': 'This is not one of the marked walls', 'แตะบนผนัง หรือใช้ "แปรง" ทาเพิ่มเอง': 'tap a wall, or use the "Brush" to paint it yourself',
  'กดย้อนกลับได้ถ้าไม่ชอบ': "press Undo if you don't like it", 'เพิ่มสี': 'Add colour', 'ทาแล้ว': 'painted', 'สีเดิม': 'Original',
  'ภาพที่ทาสี': 'Painted photo', 'ภาพทาสี': 'Painted photo', 'บันทึกภาพในโปรเจกต์แล้ว': 'Saved to projects', 'บันทึกรูปลงเครื่องแล้ว': 'Image saved',
  'บันทึกในโปรเจกต์แล้ว': 'Saved to projects', 'บันทึกชุดสี': 'Save palette', 'เริ่มจากภาพเดิม': 'Start from the original', 'แก้ไขภาพนี้ต่อ': 'Keep editing this photo',
  'เปิดภาพไม่ได้ ลองใหม่อีกครั้ง': "Couldn't open the image. Please try again", 'เปิดรูปไม่ได้': "Couldn't open the photo", 'เลือกรูปตัวอย่างก่อน': 'Choose a sample photo first',
  'ใช้สีที่เลือกไว้': 'Use the chosen colours', 'พื้นที่': 'areas', 'ภาพโดย': 'Photo by',
  'ดูผิวใกล้': 'Close-up', 'ซูม': 'Zoom', 'ดูผิวผนังใกล้ ๆ': 'See the surface up close', 'ซูมเข้า': 'Zoom in', 'ซูมออก': 'Zoom out', 'พอดีจอ': 'Fit to screen',
  'ใช้สองนิ้วถ่างหรือหุบเพื่อซูม': 'Pinch with two fingers to zoom', 'ลากเพื่อเลื่อนภาพ': 'drag to move the photo',
  'ภาพจำลองผิวผนังขนาดจริง': 'Real-size surface preview', 'ผนัง 1.2 × 1.2 ม. (มองจากระยะ 2–3 ม.)': 'Wall 1.2 × 1.2 m (seen from 2–3 m)',
  'ใกล้ ๆ 30 × 30 ซม. (มองจากระยะครึ่งเมตร)': 'Close-up 30 × 30 cm (seen from half a metre)', 'ความชัดของลาย': 'Finish strength',
  'ค่าเริ่มต้น 160% เพื่อให้เห็นลายบนจอมือถือ': 'Default 160% so finishes show on a phone screen', '100% = ตามลายที่วาดไว้': '100% = as drawn',
  'อยากดูบนภาพห้อง: ใช้สองนิ้วถ่างบนภาพ หรือกดปุ่ม + มุมขวาบนของภาพ': 'To look on the room photo: pinch with two fingers, or press + at the top right of the photo',

  // ---- paint type → shade → finish ----
  'ชนิดสี': 'Paint type', 'ชนิดสี SEE': 'SEE paint type', 'เลือกชนิดสี': 'Choose a paint type', 'เลือกชนิดสีก่อน': 'Choose a paint type first',
  'เลือกชนิดสีก่อน แล้วแอปจะเปิดเฉดที่ชนิดนั้นมีขายจริง และลายที่ชนิดนั้นทำได้เท่านั้น': 'Choose a paint type first: the app then shows only the shades it is sold in and the finishes it can make',
  'แตะเพื่อเปลี่ยนชนิดสี': 'tap to change paint type', 'ยังไม่ใช่สี SEE': 'Not a SEE paint yet', 'แตะเพื่อเลือกชนิดสี แล้วเลือกเฉด': 'tap to choose a paint type, then a shade',
  'เฉดอ้างอิง': 'reference shade', 'พัดอ้างอิง (NCS · TOA)': 'Reference decks (NCS · TOA)', 'ทุกสีในพัด': 'Whole deck', 'เลือกเฉด': 'Choose a shade',
  'โทนสีที่อยากได้': 'Tone you want', 'ชุดสีแนะนำ · แตะเพื่อเริ่มทา': 'Suggested palettes · tap to start painting',
  'ไม่แนะนำสำหรับภายนอก': 'Not recommended for exterior', 'ไม่แนะนำสำหรับภายใน': 'Not recommended for interior',
  'สีทาผนังทั่วไปไม่มีลาย': 'regular wall paint has no finish', 'ผิวเรียบ (สีทาทั่วไปไม่มีลาย)': 'Smooth (regular paint has no finish)',
  'อยากได้ลาย? แตะเพื่อเลือกชนิดสีสร้างลาย': 'Want a finish? Tap to choose a decorative paint',
  'ถ้าอยากได้ลาย เลือกชนิดสีสร้างลายก่อน แล้วเลือกเฉดของชนิดนั้น': 'for a finish, choose a decorative paint first, then one of its shades',
  'เลือกเฉดสีก่อน แล้วค่อยเลือกลาย': 'Choose a shade first, then a finish',
  'ลาย': 'Finish', 'ลายและผิวสัมผัส': 'Finishes and textures', 'เลือกลายหรือผิวสัมผัส': 'Choose a finish or texture', 'ลายที่ทำได้กับสีนี้': 'Finishes this paint can make',
  'ผิวเรียบ': 'Smooth', 'สีเรียบ': 'Smooth', 'ไม่มีลาย ผิวเรียบปกติ': 'No finish, normal smooth wall', 'ยังไม่ได้เลือกลาย': 'No finish chosen',
  'แตะเพื่อลองทาลายนี้': 'Tap to try this finish', 'แตะเพื่อเปลี่ยน': 'tap to change', 'ปรับขนาดลาย': 'Finish scale',
  'ภาพตัวอย่างแต่ละช่องคือผนังจริง 60 × 60 ซม.': 'Each preview square is a real 60 × 60 cm wall', 'ลายบนภาพถูกย่อขยายตามความสูงผนังจริง': 'finishes on the photo are scaled to the real wall height',
  'ความสูงผนังในภาพ (เมตร)': 'Wall height in the photo (m)',
  'ห้องทั่วไปสูง 2.4–2.7 ม.': 'Rooms are usually 2.4–2.7 m high', 'ผนังนอกอาคาร 1 ชั้น ~3 ม.': 'a one-storey outside wall is ~3 m',
  'ถ้าลายดูใหญ่หรือเล็กไป ปรับขนาดลายได้': 'if the finish looks too big or small, adjust its scale',
  'ลายของฉัน': 'My finishes', 'ลายของฉัน (จากรูปตัวอย่างจริง)': 'My finishes (from real sample photos)', 'ลายเสริม': 'Extra finishes',
  '+ เพิ่มลายใหม่จากรูปตัวอย่างจริง': '+ Add a finish from a real sample photo', 'เพิ่มลายจากรูปตัวอย่างจริง': 'Add a finish from a real sample photo',
  'ถ่ายรูปแผ่นตัวอย่างหรือผนังจริงตรง ๆ แสงสม่ำเสมอ แอปจะเก็บเฉพาะลวดลาย (ไม่เก็บสี) แล้วนำไปใช้กับทุกเฉดในพัดสีได้': 'Photograph a sample board or real wall straight on in even light. The app keeps only the pattern (not the colour) and can use it with every shade',
  'เก็บในเครื่องนี้เท่านั้น': 'stored on this device only', 'ชื่อลาย': 'Finish name', 'เช่น ฉาบเกรียงหยาบ': 'e.g. rough trowel',
  'ความกว้างจริงของส่วนที่ถ่าย (ซม.)': 'Real width of the photographed area (cm)', 'บันทึกลายนี้': 'Save this finish', 'ลบลายนี้': 'Delete this finish', 'เพิ่มลายแล้ว': 'Finish added',

  // ---- paint types, tones, moods (also filled from data below) ----
  'โทนอุ่น': 'Warm tone', 'โทนเย็น': 'Cool tone',
  'กราฟคลีน': 'GrafClean', 'อีซี่คลีน': 'Easy Clean', 'อีโคสเฟียร์': 'Ecosphere', 'ไบโอสเฟียร์': 'Biosphere', 'ซิลค์ คลีน': 'Silk Clean',
  'คัลเลอร์ ซีเมนต์': 'Color Cement', 'สตุคกี้': 'Stuki', 'สตุคกี้ พรีเมี่ยม': 'Stuki', 'เมทัลลิค ลอฟท์': 'Metallic Loft', 'สโตน เดคคอร์': 'Stone Decor',
  'ลิโมร่า': 'Limora', 'คัลเลอร์ สตัคโค': 'Color Stucco', 'สตัคโค บอนด์': 'Stucco Bond', 'ซีเมนต์ แบริเออร์': 'Cement Barrier',

  // ---- finish "how it is applied" notes ----
  'ฉาบเกรียงสแตนเลสเรียบ ขัดมันเบา ๆ': 'Smooth stainless trowel, lightly burnished', 'ลากหวี/แปรงแนวนอน เป็นริ้วถี่ราว 1 ซม.': 'Horizontal comb/brush strokes about 1 cm apart',
  'ฉาบบาง ตบฟองน้ำ/เกรียงให้ลายพลิ้ว': 'Thin coat, sponged or troweled into soft waves', 'ฉาบเกรียงหลายทิศ เกลี่ยเป็นเมฆหิน': 'Trowelled in many directions into stone clouds',
  'สลัดเป็นหยด แล้วกดเกรียงให้แบน': 'Flicked into drops, then flattened with a trowel', 'เกลี่ยสองโทนนุ่ม ๆ เป็นม่านเมฆ': 'Two tones blended softly into clouds',
  'ทาด้วยแปรง/ลูกกลิ้ง ผิวทรายละเอียด': 'Brush or roller, fine sandy surface', 'ฉาบเกรียงสแตนเลส ลายปูนเปลือยแบบลอฟท์': 'Stainless trowel, loft-style bare-concrete look',
  'ปาดเกรียงหนาเป็นแผ่น ขอบนูน (เกรียงยาว ~28 ซม.)': 'Thick trowel patches with raised edges (~28 cm trowel)',
  'ฉาบสองโทนซ้อน ขัดมันเงาแบบหินอ่อน': 'Two layered tones, polished like marble', 'ฉาบเกรียงสแตนเลสสปริงญี่ปุ่นหลายชั้น ขัดมันจนเงา': 'Many coats with a Japanese spring trowel, polished to a shine',
  'กลิ้ง/พ่น ผิวเม็ดทรายราว 1 มม.': 'Rolled or sprayed, ~1 mm sand grain', 'ฉาบ/พ่น เม็ดใหญ่ราว 3 มม.': 'Trowelled or sprayed, ~3 mm grain',
  'ปาดเกรียงข้ามเป็นแผ่น ๆ แบบผนังสเปน': 'Cross-trowelled patches like a Spanish wall', 'ลากหวีแนวตั้ง ร่องลึกเหมือนเสี้ยนไม้': 'Vertical comb, deep grooves like wood grain',
  'กลิ้งแล้วปาดเกรียงพลาสติกไขว้ ให้เห็นเม็ดหิน': 'Rolled, then cross-wiped with a plastic trowel to show the stone grains',
  'ปาดเกรียงเป็นวงโค้ง ประกายโลหะ': 'Trowelled in arcs, metallic sheen', 'ปัดแปรงขนธรรมชาติไขว้หลายทิศ ผิวด้าน': 'Natural-bristle brush crossed in many directions, matt',
  'แปรงขนธรรมชาติไขว้ แล้วปาดเกรียงพลาสติก': 'Crossed natural-bristle brush, then a plastic trowel', 'แกรนิต': 'Granite',

  // ---- SEE colour names that have no English in the data ----
  'สีขาวอาคาเดียร์ไวท์': 'Arcadia White', 'สีขาวงาช้าง': 'Ivory White', 'สีขาวมิโมซ่า': 'Mimosa White', 'สีมาราเกซพิงค์': 'Marrakesh Pink',
  'เทาหมอก': 'Mist Grey', 'สีวนิลามิสต์': 'Vanilla Mist', 'สีมอร์นิ่งมิสต์': 'Morning Mist', 'สีครีมงาช้าง': 'Ivory Cream',
  'สีแคนเบอร์ร่าบีช': 'Canberra Beach', 'สีแซนดูน': 'Sand Dune', 'สีซิดนีย์ โคสท์': 'Sydney Coast', 'สีไลม์เชอเบท': 'Lime Sherbet',
  'สีฟรอสต์เลค': 'Frost Lake', 'สีเชอรี่บลอซัม': 'Cherry Blossom', 'สีสกาเลตเรด': 'Scarlet Red', 'สีโกลด์โคส': 'Gold Coast',
  'สีคานารีเยลโล': 'Canary Yellow', 'สีโมรอคคันเคลย์': 'Moroccan Clay', 'สีไวท์คอรัล': 'White Coral', 'สีแอชเกรย์': 'Ash Grey',
  'สีชาโคลแบลค': 'Charcoal Black', 'สีออทัมลีฟ': 'Autumn Leaf', 'สีม่วงแมคโนเลีย': 'Magnolia Purple', 'สีขาวนม': 'Milk White',
  'สีใส': 'Clear', 'สีแดงเบอร์รี่': 'Berry Red', 'สีดำ': 'Black', 'ไทย': 'ไทย',
  'จระเข้ 9102 ดับบลิว น้ำยาเคลือบพื้นและผนังกันคราบสกปรก': 'Jorakay 9102 W anti-stain floor & wall coating',
  'จระเข้ 9601 ดับบลิว น้ำยาเคลือบเงาผนัง': 'Jorakay 9601 W gloss wall coating', 'จระเข้ 9602 เอส น้ำยาเคลือบเงาพื้น': 'Jorakay 9602 S gloss floor coating',
  'สีจระเข้ บีแว๊กซ์ พรีเมี่ยม': 'B-Wax Premium', 'บีแว๊กซ์ พรีเมี่ยม': 'B-Wax Premium', 'สีจระเข้เฟรช คอนกรีต ไพรเมอร์': 'Fresh Concrete Primer',
  'เฟรช คอนกรีต ไพรเมอร์': 'Fresh Concrete Primer', 'สีจระเข้ดัสท์ ไพรเมอร์': 'Dust Primer', 'ดัสท์ ไพรเมอร์': 'Dust Primer',
  'สีจระเข้ อัลทิเมท ไพรเมอร์': 'Ultimate Primer', 'อัลทิเมท ไพรเมอร์': 'Ultimate Primer',

  // ---- photo library: categories and walls ----
  'คาเฟ่': 'Café', 'ร้านค้า · ร้านอาหาร': 'Shops · restaurants', 'ภายนอกบ้าน': 'House exterior', 'อาคารสูง': 'High-rise',
  'ผนังหลัก': 'Main wall', 'ผนังซ้าย': 'Left wall', 'ผนังขวา': 'Right wall', 'ผนังด้านซ้าย': 'Left wall', 'ผนังด้านขวา': 'Right wall',
  'ผนังด้านหน้า': 'Front wall', 'ผนังข้าง': 'Side wall', 'ผนังข้างบันได': 'Stair wall', 'ผนังบันได': 'Stair wall', 'ผนังข้างอาคาร': 'Side of building', 'ผนังบ้าน': 'House wall',
  'ผนังร้าน': 'Shop wall', 'ผนังส่วนบน': 'Upper wall', 'ผนังส่วนล่าง': 'Lower wall', 'ผนังหลังชั้นวาง': 'Wall behind shelves', 'ผนังหัวเตียง': 'Headboard wall',
  'ผนังห้อง': 'Room wall', 'ผนังอาคาร': 'Building wall', 'ผนังเสาใหญ่': 'Large column wall', 'ผนังเหลือง': 'Yellow wall', 'ผนังโรงรถ': 'Garage wall',
  'กรอบหน้าต่างสีแดง': 'Red window frames', 'แถบชมพู': 'Pink band', 'แถบฟ้า': 'Blue band', 'แผงสีส้ม': 'Orange panel', 'โครงอาคาร': 'Building frame',
  // walls marked 2026-12-20 (〶008 · hotels, spas and the rest of the library)
  'ผนังชั้นบน': 'Upper-floor wall', 'ผนังชั้นล่าง': 'Ground-floor wall', 'รั้ว': 'Fence', 'ผนังกรอบชั้นบน': 'Upper-floor frame', 'ผนังหลัง': 'Back wall', 'ผนังจั่ว': 'Gable wall', 'ผนังช่วงกลาง': 'Middle wall', 'ผนังหลังเคาน์เตอร์': 'Wall behind the counter',
  'ผนังอาคารหลัก': 'Main building wall', 'ผนังอาคารรอง': 'Second building wall', 'กรอบอาคารสีขาว': 'White building frame', 'ผนังสี': 'Coloured wall',
  'ผนังกลาง': 'Middle wall', 'ผนังกล่องชั้นบน': 'Upper box wall', 'ผนังตึกที่ 1': 'Building 1 wall', 'ผนังตึกที่ 2': 'Building 2 wall', 'ผนังตึกที่ 3': 'Building 3 wall',
  'ผนังระเบียง': 'Balcony wall', 'ผนังหน้าตึก': 'Building front', 'ผนังลายคาด': 'Striped wall', 'ผนังตึกแถวกลาง': 'Middle shophouse wall',
  'ผนังตึกซ้ายชั้นบน': 'Left building, upper floor', 'ผนังตึกซ้ายชั้นล่าง': 'Left building, ground floor', 'ผนังปูน': 'Plaster wall', 'ผนังข้างโต๊ะ': 'Wall by the desk',
  'ฝ้า': 'Ceiling', 'ผนังซ้ายด้านใน': 'Left inner wall', 'ผนังตึกขวา': 'Right building wall', 'ผนังด้านในร้าน': 'Shop inner wall', 'ผนังหลักเหนือกรุย': 'Main wall above the rail', 'ผนังหลักใต้กรุย': 'Main wall below the rail', 'บัวพื้น': 'Skirting', 'บัว': 'Mouldings', 'เชิงชาย': 'Fascia', 'ผนังช่องเว้า': 'Recessed wall', 'ผนังด้านใน': 'Inner wall', 'กล่องฮู้ด': 'Hood box', 'ผนังขวาส่วนบน': 'Right wall, upper part', 'ผนังขวาส่วนล่าง': 'Right wall, lower part', 'ผนังซ้ายส่วนบน': 'Left wall, upper part', 'ผนังซ้ายส่วนล่าง': 'Left wall, lower part', 'ผนังหลังส่วนบน': 'Back wall, upper part', 'ผนังหลังส่วนล่าง': 'Back wall, lower part', 'ผนังนอกระเบียง': 'Wall beyond the balcony', 'ใต้ชายคา': 'Eave soffit', 'เสาซ้ายด้านข้าง': 'Left column side', 'ผนังในทางเดิน': 'Arcade back wall', 'ใต้ทางเดิน': 'Arcade soffit', 'ด้านข้างเสา': 'Column sides', 'บัวคาด': 'Cornice band', 'กรอบชั้นวาง': 'Shelf frame', 'ไม้เชิงชาย': 'Fascia board', 'ขอบระเบียง': 'Balcony slab edge', 'ใต้ระเบียง': 'Balcony soffit', 'ผนังปีกข้าง': 'Side wing wall', 'ขอบหลังคา': 'Roof edge', 'บัวและเชิงชาย': 'Trim and fascia', 'ขอบซุ้มโค้ง': 'Arch reveal', 'ผนังข้างห้องนอน': 'Bedroom side wall', 'คาน': 'Beam', 'ใต้คาน': 'Beam underside', 'กรอบหน้าต่าง': 'Window frame', 'วงกบประตู': 'Door frame', 'ผนังหลังเหนือกรุย': 'Back wall above the rail', 'ผนังหลังใต้กรุย': 'Back wall below the rail', 'ผนังซ้ายเหนือกรุย': 'Left wall above the rail', 'ผนังซ้ายใต้กรุย': 'Left wall below the rail',
  'ผนังหน้าต่าง': 'Window wall','ผนังบนซ้าย': 'Upper left wall', 'ผนังล่างซ้าย': 'Lower left wall', 'ผนังบนขวา': 'Upper right wall', 'ผนังล่างขวา': 'Lower right wall',
  'ผนังข้างขวา': 'Right side wall', 'ผนังชั้นวาง': 'Shelf wall', 'ผนังเตาผิง': 'Fireplace wall', 'ผนังครัว': 'Kitchen wall', 'เสาปูน': 'Plaster column',
  'ฝ้าเพดานโครงเปลือย': 'Exposed ceiling', 'ผนังไม้ฝา': 'Board wall', 'ผนังห้องประชุม': 'Meeting-room wall', 'แถบผนังเหนือห้องกระจก': 'Band above the glass room',
  'ผนังพัดลม': 'Fan wall', 'ผนังบาร์': 'Bar wall', 'หน้าเคาน์เตอร์บาร์': 'Bar counter front', 'ข้างเคาน์เตอร์': 'Counter side', 'ผนังซุ้มโค้ง': 'Arch wall',
  'ผนังปูนซ้าย': 'Left plaster wall', 'ผนังใต้เคาน์เตอร์': 'Under-counter wall', 'ผนังชั้นลอย': 'Mezzanine wall', 'ผนังข้างประตู': 'Wall by the door', 'ฝ้าหลุม': 'Recessed ceiling', 'ผนังโค้งซ้าย': 'Left curved wall',
  'ผนังโค้งขวา': 'Right curved wall', 'ผนังมุมซ้าย': 'Left corner wall', 'เสาซ้าย': 'Left column', 'เสาขวา': 'Right column', 'ผนังเสาซ้าย': 'Left column wall',
  'ผนังกั้น': 'Partition wall', 'ผนังห้องนอน': 'Bedroom wall', 'ผนังอาคารสีขาว': 'White building wall', 'ผนังข้างบานกระจก': 'Wall by the glass doors',
  'ผนังสวน': 'Garden wall', 'ผนังหลังเตียง': 'Wall behind the bed', 'ผนังข้างม่าน': 'Wall by the curtains', 'ผนังเหนือหน้าต่าง': 'Wall above the window',
  'ผนังไฟเรขาคณิต': 'Geometric light wall',
  'เปลี่ยนสีหรือลายได้ทุกเมื่อหลังเปิดภาพ': 'change colours or finishes any time after opening',

  // ---- projects ----
  'บันทึกลงโปรเจกต์': 'Save to a project', 'ย้ายไปโปรเจกต์': 'Move to a project', 'ไม่ระบุโปรเจกต์': 'No project', 'โปรเจกต์ใหม่': 'New project',
  'ชื่อภาพ': 'Picture name', 'ชื่อที่บันทึก': 'Name', 'ชื่อโปรเจกต์': 'Project name', 'เช่น บ้านคุณแม่': "e.g. Mum's house", 'แตะโปรเจกต์เพื่อบันทึก': 'Tap a project to save into it',
  'สร้างและบันทึก': 'Create and save', 'สร้างโปรเจกต์': 'Create project', 'บันทึกแล้ว': 'Saved', 'ย้ายแล้ว': 'Moved', 'ดูโปรเจกต์': 'View project',
  'โปรเจกต์ทั้งหมด': 'All projects', 'เปลี่ยนชื่อ': 'Rename', 'เปลี่ยนชื่อโปรเจกต์': 'Rename project', 'ลบโปรเจกต์': 'Delete project', 'ย้ายโปรเจกต์': 'Move',
  'ลบโปรเจกต์ เก็บของข้างในไว้': 'Delete project, keep what is inside', 'ลบโปรเจกต์และของข้างในทั้งหมด': 'Delete project and everything in it',
  'ของข้างในจะย้ายไปอยู่ที่ "ไม่ระบุโปรเจกต์"': 'What is inside moves to "No project"', 'แตะอีกครั้งเพื่อลบ': 'Tap again to delete', 'ลบแล้วเอากลับมาไม่ได้': 'This cannot be undone',
  'แก้ต่อ': 'Keep editing', 'ภาพของฉัน': 'My photo', 'ยังไม่มีอะไรในโปรเจกต์นี้': 'Nothing in this project yet', 'ใส่ชื่อโปรเจกต์ก่อน': 'Type a project name first',
  'เปิดภาพนี้แก้ต่อไม่ได้': "Couldn't open this picture for editing", 'เปิดภาพเดิมแล้ว สี ลาย และแสงอยู่ครบ': 'Opened with the same colours, finishes and light', 'บันทึกไม่ได้ พื้นที่ในเครื่องอาจเต็ม': "Couldn't save. The device may be full",
  'ชุดสีและภาพที่บันทึก': 'Saved palettes and photos', 'ยังไม่มีโปรเจกต์': 'No projects yet',
  'บันทึกภาพที่ทาสี ชุดสี หรือผลจับคู่สีไว้ที่นี่ ข้อมูลอยู่ในเครื่องนี้เท่านั้น': 'Painted photos, palettes and colour matches you save appear here. They stay on this device',
  'อุปกรณ์นี้บันทึกข้อมูลไม่ได้ (อาจอยู่ในโหมดส่วนตัว)': "This device can't save data (it may be in private mode)",

  // ---- calculator ----
  'ความกว้างผนังรวม (ม.)': 'Total wall width (m)', 'ความสูง (ม.)': 'Height (m)', 'ประตู (บาน)': 'Doors', 'หน้าต่าง (บาน)': 'Windows',
  'จำนวนรอบที่ทา': 'Coats', 'อัตราทา (ตร.ม./ลิตร/รอบ)': 'Coverage (m² per litre per coat)', 'แนะนำให้ซื้อ': 'We suggest buying',
  'อัตราทาจริงดูที่ฉลากผลิตภัณฑ์ · ค่าเริ่มต้นเป็นค่าประมาณสำหรับสีน้ำทั่วไป': 'Check the label for real coverage · the default is an estimate for ordinary water-based paint',
  'สินค้านี้ขายเป็นกิโลกรัม ใส่อัตราทาเป็น ตร.ม./กก. ตามฉลาก': 'This product is sold by the kilogram: enter coverage as m²/kg from the label',
  'ประตูคิด 1.89 ตร.ม. หน้าต่างคิด 1.44 ตร.ม.': 'a door counts as 1.89 m², a window as 1.44 m²', 'ลิตร': 'L', 'กก.': 'kg',

  // ---- contact, more, install ----
  'ติดต่อ SEE Jorakay': 'Contact SEE Jorakay', 'โทร · LINE · โซเชียล ›': 'Call · LINE · Social ›', 'หาร้านค้า SEE SHOP': 'Find a SEE SHOP',
  'หาร้านค้า SEE SHOP ใกล้คุณ': 'Find a SEE SHOP near you', 'ค้นหาร้าน': 'Find a store', 'สั่งซื้อสีออนไลน์': 'Buy paint online',
  'ปรึกษาเรื่องสี เราพร้อมช่วย': "Questions about colour? We're here to help",
  'สอบถามเฉดสี สีสร้างลาย การเลือกรุ่นสี หรือหาร้านใกล้บ้าน': 'Ask about shades, decorative finishes, choosing a product, or a store near you',
  'ข้อมูลติดต่อจากเว็บไซต์ทางการของ SEE Jorakay': 'Contact details from the official SEE Jorakay website',
  'บริษัท จระเข้ คอร์ปอเรชั่น จำกัด (สำนักงานใหญ่)': 'Jorakay Corporation Co., Ltd. (Head Office)',
  'เลขที่ 10 ถนนกรุงเทพกรีฑา แขวงทับช้าง เขตสะพานสูง กรุงเทพมหานคร 10250': '10 Krungthep Kreetha Road, Thap Chang, Saphan Sung, Bangkok 10250, Thailand',
  'เกี่ยวกับข้อมูลสี': 'About the colour data', 'สีอื่นใช้ค่าประมาณจากภาพบนเว็บไซต์': 'other colours use values estimated from website images',
  'เมื่อได้ค่าวัดจริงจากฝ่ายผลิต นำเข้าแทนได้ทันที': 'measured values from production can replace them at any time',
  'สีบนจอแต่ละเครื่องแสดงต่างกัน ก่อนสั่งซื้อจริงควรเทียบกับพัดสีหรือแผ่นตัวอย่างสีจริงเสมอ': 'Screens show colour differently. Always check a real fan deck or sample before you buy',
  'ติดตั้งแอปลงเครื่อง': 'Install the app', 'ติดตั้งแอป': 'Install app',
  'Android/Windows: กดปุ่ม "ติดตั้ง" ในเบราว์เซอร์ · iPhone/iPad: เปิดใน Safari กดปุ่มแชร์ แล้วเลือก "เพิ่มไปยังหน้าจอโฮม"': 'Android/Windows: press "Install" in the browser · iPhone/iPad: open in Safari, tap Share, then "Add to Home Screen"',
  'SEE Color Studio V.0 · ต้นแบบ': 'SEE Color Studio V.0 · prototype',
  'เลือกเฉดสี จับคู่สีจากกล้อง และลองเปลี่ยนสีบ้านจากภาพถ่าย ด้วยพัดสี SEE Jorakay': 'Pick shades, match colours with your camera and repaint your home in a photo with SEE Jorakay colours',
}));

// Built from data that already carries English: finishes, paint groups, tones, moods, categories
for (const f of FINISHES) if (f.en) D.set(f.name, f.en);
for (const g of PAINT_GROUPS) if (g.en) D.set(g.th, g.en);
for (const t of Object.values(TONES)) { D.set(t.th, t.en); if (t.hintEn) D.set(t.hint, t.hintEn); }
for (const m of Object.values(MOODS)) if (m.en) D.set(m.th, m.en);
const CAT_EN = { exterior: 'House exterior', highrise: 'High-rise', living: 'Living room', bedroom: 'Bedroom', kids: "Kids' room", kitchen: 'Kitchen', dining: 'Dining room', office: 'Office', commercial: 'Shops · restaurants', cafe: 'Café', showroom: 'Showroom', hotel: 'Hotel · resort', spa: 'Spa' };
for (const c of ROOM_CATS) if (CAT_EN[c.id]) D.set(c.th, CAT_EN[c.id]);
for (const r of ROOMS) if (r.note && r.noteEn) D.set(r.note, r.noteEn);
for (const [k, v] of Object.entries(MORE)) D.set(k, v);
for (const l of LIGHTS) D.set(l.th, l.en);
for (const d of DAY) D.set(d.th, d.en);
for (const f of FIXTURES) D.set(f.th, f.en);
// light tool on the photo (2026-12-20)
for (const [th, en] of [
  ['ช่วงเวลา', 'Time of day'], ['หลอดไฟในห้อง', 'Room lights'], ['ไม่เปิดไฟ', 'Lights off'], ['ความแรงไฟ', 'Light strength'],
  ['ปิดไฟทุกดวง', 'All lights off'], ['ปิดไฟดวงนี้แล้ว', 'Light switched off'],
  ['ค่ำแล้ว เปิดไฟให้อัตโนมัติ · แตะไฟเพื่อปิด', 'Evening: lights switched on for you · tap a light to turn it off'],
  ['ค่ำแล้ว เปิดไฟในห้องให้อัตโนมัติ', 'Evening: room lights switched on for you'],
  ['กลางวันไม่ต้องเปิดไฟ · ปิดไฟให้แล้ว', 'Daytime needs no lights · lights switched off'],
  ['แตะบนภาพเพื่อวางโคมไฟ · แตะหลอดไฟในภาพเพื่อเปิด', 'Tap the photo to place a light · tap a lamp in the photo to switch it on'],
  ['เปิดไฟจากโคมนี้แล้ว · ลองเลื่อนช่วงเวลาไป "กลางคืน"', 'Lamp switched on · try sliding the time to "Night"'],
  ['ชนิดโคม', 'Fixture'],
  ['ติดดาวน์ไลท์ที่ขอบบนของผนังแล้ว · ลากเพื่อย้าย', 'Downlight fitted at the top of the wall · drag to move'],
  ['วางไฟส่องขึ้นที่โคนผนังแล้ว · ลากเพื่อย้าย', 'Uplight placed at the foot of the wall · drag to move'],
  ['ติดโคมกิ่งบนผนังแล้ว · ลากเพื่อย้าย', 'Sconce fitted on the wall · drag to move'],
  ['ดูสีตอนเช้า เย็น กลางคืน หรือเปิดไฟในห้อง · แตะเพื่อปรับแสงบนภาพ', 'See colours in the morning, evening or at night, or with the lights on · tap to change the light on the photo'],
  ['จำลองโดยประมาณ · แตะเพื่อปรับแสงบนภาพ', 'An estimate · tap to change the light on the photo'],
  ['แตะหลอดไฟในภาพเพื่อเปิด · แตะที่อื่นเพื่อวางโคมไฟเพิ่ม · ลากเพื่อย้าย · แตะซ้ำเพื่อปิด', 'Tap a lamp in the photo to switch it on · tap elsewhere to add a light · drag to move · tap again to switch off'],
  ['แตะบนภาพเพื่อวางโคมไฟ (ได้ถึง 6 ดวง) · ลากเพื่อย้าย · แตะซ้ำเพื่อปิด', 'Tap the photo to place a light (up to 6) · drag to move · tap again to switch off'],
]) D.set(th, en);
for (const [th, en] of [['Color Cement · คัลเลอร์ ซีเมนต์', 'Color Cement'], ['Stuki Premium · สตุคกี้ พรีเมี่ยม', 'Stuki Premium'], ['Color Stucco · คัลเลอร์ สตัคโค', 'Color Stucco'], ['Stone Decor · สโตน เดคคอร์', 'Stone Decor'], ['Metallic Loft · เมทัลลิค ลอฟท์', 'Metallic Loft'], ['Limora · ลิโมร่า', 'Limora']]) D.set(th, en);

// After the colour data loads: colour names, and labels that prefer English
export function localizeDb(db) {
  if (!isEn) return;
  for (const c of db.colors || []) if (c.name && c.en && !D.has(c.name)) D.set(c.name, c.en);
  db.label = c => c.code || c.en || c.name;
  db.sublabel = c => (c.code ? c.en || c.name : '');
}

// Texts with numbers or names inside
const tl = s => toEnglish(s.trim());
const P = [
  [/^([\d,]+) เฉด$/, (m, n) => `${n} shades`],
  [/^SEE ([\d,]+) เฉด$/, (m, n) => `SEE ${n} shades`],
  [/^(.*\S) ([\d,]+) เฉด$/, (m, a, n) => `${tl(a)} · ${n} shades`],
  [/^(\d+) ภาพ$/, (m, n) => `${n} photos`],
  [/^(\d+) รายการ$/, (m, n) => `${n} item${n === '1' ? '' : 's'}`],
  [/^ไฟ (\d+) ดวง$/, (m, n) => `${n} light${n === '1' ? '' : 's'}`],
  [/^([^·]*[\u0e00-\u0e7f][^·]*) ([\d,]+K)$/, (m, a, k) => `${tl(a)} ${k}`],
  [/^(\d+) พื้นที่$/, (m, n) => `${n} area${n === '1' ? '' : 's'}`],
  [/^พบ ([\d,]+) เฉด จากทุกพัดสี$/, (m, n) => `Found ${n} shades across all decks`],
  [/^ความสว่าง ([+\-]?[\d.]+)$/, (m, v) => `Brightness ${v}`],
  [/^แถบ (\d+)$/, (m, n) => `Strip ${n}`],
  [/^แถบ (\d+) ช่อง (\d+)$/, (m, a, b) => `Strip ${a} · chip ${b}`],
  [/^([\d.]+) (ลิตร|กก\.)$/, (m, n, u) => `${n} ${toEnglish(u)}`],
  [/^(.+) \(((?:[\d.]+ (?:ลิตร|กก\.)(?:, )?)+)\)$/, (m, p, sizes) => `${tl(p)} (${sizes.replace(/ลิตร/g, 'L').replace(/กก\./g, 'kg')})`],
  [/^โทร (.+)$/, (m, v) => `Call ${v}`],
  [/^จากรูปตัวอย่าง (\d+) ซม\.$/, (m, n) => `From a ${n} cm sample photo`],
  [/^ลาย: (.+)$/, (m, v) => `Finishes: ${v.split(' · ').map(tl).join(' · ')}`],
  [/^ลายของ (.+)$/, (m, v) => `${tl(v)} finishes`],
  [/^แตะเพื่อเลือกลายของ (.+)$/, (m, v) => `Tap to choose a ${tl(v)} finish`],
  [/^เลือกลาย (.+)$/, (m, v) => `Choose a ${tl(v)} finish`],
  [/^แตะผนังเพื่อทา (.+)$/, (m, v) => `Tap a wall to paint ${tl(v)}`],
  [/^เฉดอ้างอิง (.+)$/, (m, v) => `${v} reference shade`],
  [/^เฉพาะ(.+)และสีกลาง$/, (m, v) => `only ${tl(v).toLowerCase()} and neutrals`],
  [/^พัดอ้างอิง: เลือกแล้วแอปใช้เฉด (.+) ที่ใกล้ที่สุด$/, (m, v) => `Reference deck: the app uses the nearest ${v} shade`],
  [/^(.+) ไม่มีใน (.+)$/, (m, a, b) => `${tl(a)} isn't available in ${b}`],
  [/^ใช้ (.+) ที่ใกล้ที่สุดแทน \(ΔE (.+)\)$/, (m, a, d) => `using the nearest, ${tl(a)}, instead (ΔE ${d})`],
  [/^(.+) เป็น(.+) \(สีทาผนังทั่วไป\) ผิวเรียบไม่มีลาย$/, (m, a, b) => `${tl(a)} is ${b} (regular wall paint): smooth, no finish`],
  [/^(.+) เป็นเฉดอ้างอิง ผิวเรียบไม่มีลาย$/, (m, a) => `${tl(a)} is a reference shade: smooth, no finish`],
  [/^ราคาเริ่มต้นบนเว็บไซต์ (.+) \(ขนาดเล็กสุด\)$/, (m, v) => `Website price from ${v} (smallest size)`],
  [/^ราคาเริ่มต้น (.+)$/, (m, v) => `from ${v}`],
  [/^(.+) ขนาด (\S+) (ลิตร|กก\.) × (\d+)$/, (m, p, s, u, n) => `${tl(p)} ${s} ${toEnglish(u)} × ${n}`],
  [/^พื้นที่ทาสุทธิ ([\d.]+) ตร\.ม\. × (\d+) รอบ$/, (m, a, n) => `Net area ${a} m² × ${n} coat${n === '1' ? '' : 's'}`],
  [/^เปลี่ยนลายผนังที่ทาไว้แล้ว (\d+) ส่วน$/, (m, n) => `Changed the finish on ${n} painted area${n === '1' ? '' : 's'}`],
  [/^แบ่งผนังไว้ (\d+) พื้นที่ \((.+)\) · (.+)$/, (m, n, list, rest) => `${n} wall area${n === '1' ? '' : 's'} marked (${list.split(' · ').map(tl).join(' · ')}) · ${tl(rest)}`],
  [/^ลองทาสี (.+) · SEE Jorakay$/, (m, v) => `Trying ${v} · SEE Jorakay`],
  [/^สีที่ใช้รหัส NCS \(([\d,]+) เฉด\) ใช้ค่ามาตรฐาน NCS$/, (m, n) => `colours with NCS codes (${n}) use NCS standard values`],
  [/^พัดสี SEE Jorakay ([\d,]+) เฉด จาก (\d+) รุ่นสี ดึงจาก (.+) เมื่อ (.+)$/, (m, n, p, s, d) => `SEE Jorakay fan deck: ${n} shades in ${p} products, taken from ${s} on ${d}`],
  [/^พัดอ้างอิงสำหรับเทียบ: NCS 2050 \(([\d,]+) เฉด\) และ TOA \(([\d,]+) เฉด\) เป็นค่าอ้างอิง ไม่ใช่ค่าที่ผู้ผลิตรับรอง$/, (m, a, b) => `reference decks: NCS 2050 (${a} shades) and TOA (${b} shades) are reference values, not certified by the makers`],
  [/^โหลดฐานข้อมูลสีไม่ได้ \((.+)\)$/, (m, v) => `Couldn't load the colour data (${v})`],
  [/^(.+?)(?: ·)? ผิวเรียบ$/, (m, a) => `${tl(a)} · smooth`],
  [/^ลาย ?(.+)$/, (m, b) => (D.has(b.trim()) ? `${D.get(b.trim())} finish` : null)],
  [/^(.+?) ?ลาย ?([^ ].*)$/, (m, a, b) => (D.has(b.trim()) ? `${tl(a)} · ${D.get(b.trim())} finish` : null)],
  [/^(.+) \(สีทาทั่วไป\)$/, (m, a) => `${tl(a)} (regular paint)`],
];
for (const [re, fn] of MORE_P) P.push([re, (...m) => fn(...m, tl)]);

const TH = /[\u0E01-\u0E3A\u0E40-\u0E5B]/; // Thai letters (not the baht sign)
const cache = new Map();
const missing = new Set();
export const tr = s => (isEn ? toEnglish(s) : s);
export function toEnglish(s) {
  if (!s || !TH.test(s)) return s;
  if (cache.has(s)) return cache.get(s);
  let out = D.get(s);
  if (out == null) for (const [re, fn] of P) { const m = s.match(re); if (m) { const r = fn(...m); if (r != null) { out = r; break; } } }
  for (const sep of [' · ', ', ', ' / ']) { // lists: translate each part, drop a part that repeats the one before
    if (out != null || !s.includes(sep)) continue;
    const parts = s.split(sep).map(p => toEnglish(p.replace(/^[\s·]+|[\s·]+$/g, ''))).filter(Boolean); // a part may keep a stray ' ·' from a pattern
    out = parts.filter((p, i) => i === 0 || p.toLowerCase() !== parts[i - 1].toLowerCase()).join(sep);
  }
  if (out == null) { out = s; missing.add(s); }
  if (cache.size < 5000) cache.set(s, out);
  return out;
}
const trKeep = v => { const a = v.match(/^[\s·]*/)[0], b = v.match(/[\s·]*$/)[0], core = v.slice(a.length, v.length - b.length); return core ? a + toEnglish(core) + b : v; };

// ---- swap the page as it is drawn ----
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'data-title', 'content'];
// names the user typed (projects, pictures) stay exactly as typed
const typed = el => !!el?.closest?.('[data-user]');
function doText(n) { const v = n.nodeValue; if (v && TH.test(v) && !typed(n.parentElement)) { const t = trKeep(v); if (t !== v) n.nodeValue = t; } }
function doEl(el) {
  if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || typed(el)) return;
  for (const a of ATTRS) { const v = el.getAttribute(a); if (v && TH.test(v)) { const t = toEnglish(v.trim()); if (t !== v) el.setAttribute(a, t); } }
}
function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1) return;
  doEl(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? doText(n) : doEl(n);
}
if (isEn) {
  document.documentElement.lang = 'en';
  walk(document.documentElement);
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(walk);
      else if (m.type === 'characterData') doText(m.target);
      else doEl(m.target);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  window.__i18nMissing = () => [...missing];
}
