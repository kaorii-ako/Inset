import {
  CalendarDays,
  CloudSun,
  FileText,
  Folder,
  Mail,
  Map,
  MessageSquare,
  Newspaper,
  Terminal,
  TrainFront,
  type LucideIcon,
} from 'lucide-react'

export type Article = { title: string; icon: LucideIcon; site: string; body: string[]; lang?: string }

export const articles: Record<string, Article> = {
  'https://mail.example/': {
    title: 'Mail',
    icon: Mail,
    site: 'Mail',
    body: ['Three unread messages.', 'Ploy: Are we still on for Osaka in March?', 'Rail Notes: Your March newsletter.', 'Files: Invoice template was shared with you.'],
  },
  'https://calendar.example/': {
    title: 'Calendar',
    icon: CalendarDays,
    site: 'Calendar',
    body: ['Sunday 14 March: travel day.', 'Monday 15 March: Kyoto by train.', 'Thursday 18 March: fly home.'],
  },
  'https://files.example/': {
    title: 'Files',
    icon: Folder,
    site: 'Files',
    body: ['Invoice template, edited yesterday.', 'Osaka budget, edited on Monday.', 'Passport scan, added in January.'],
  },
  'https://chat.example/': {
    title: 'Chat',
    icon: MessageSquare,
    site: 'Chat',
    body: ['Ploy: The morning flight is better if the price is close.', 'You: I will look for one under 12,000.'],
  },
  'https://railnotes.example/kansai': {
    title: 'Kansai rail passes compared',
    icon: TrainFront,
    site: 'Rail notes',
    body: [
      'A pass pays for itself only if you leave the city. Two days of trips to Kyoto, Nara or Kobe is about where it starts to make sense.',
      'If you plan to stay inside Osaka, single tickets cost less. The city loop and the main north to south line cover most places a visitor goes.',
      'Buy the pass before you land when you can. The counter at the airport station is slow in the late afternoon, when most flights arrive.',
      'Passes count calendar days, not hours. A pass first used at 20:00 has already spent a whole day by midnight.',
    ],
  },
  'https://forecast.example/osaka': {
    title: 'Osaka in March',
    icon: CloudSun,
    site: 'Forecast',
    body: [
      'Expect 6 to 14 degrees in the middle of March, with rain on about one day in three.',
      'Evenings are cold enough for a coat. Afternoons in the sun are not.',
    ],
  },
  'https://citymaps.example/osaka/th': {
    title: 'แผนที่รถไฟใต้ดินโอซาก้า',
    icon: Map,
    site: 'City maps',
    lang: 'th',
    body: [
      'รถไฟใต้ดินโอซาก้ามีเก้าสาย สายสีแดงวิ่งจากเหนือลงใต้และผ่านย่านหลักของเมือง',
      'ค่าโดยสารเริ่มต้นประมาณ ฿45 ต่อเที่ยว บัตรหนึ่งวันคุ้มกว่าถ้าขึ้นรถไฟเกินสี่ครั้ง',
    ],
  },
  'https://files.example/invoice': {
    title: 'Invoice template',
    icon: FileText,
    site: 'Files',
    body: ['Invoice number, date, and who it is for.', 'List each item with its price. Put the total and the due date at the end.'],
  },
  'https://penguinpost.example/scaling': {
    title: 'Fractional scaling on Wayland',
    icon: Terminal,
    site: 'Penguin post',
    body: [
      'Text looks soft at 125% when a program draws at 200% and the compositor shrinks the result.',
      'Programs that ask for the real scale draw once at the right size, so edges stay sharp.',
    ],
  },
  'https://ledger.example/': {
    title: 'The Morning Ledger',
    icon: Newspaper,
    site: 'The Morning Ledger',
    body: ['Night trains return to three routes this spring.', 'City library opens its map room to the public.', 'Why small towns are repairing their own radios.'],
  },
}
