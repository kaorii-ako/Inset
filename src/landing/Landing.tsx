import { brand } from '../brand.ts'
import button from '../components/Button.module.css'
import { SiteFrame } from './Document.tsx'
import styles from './Landing.module.css'
import release from './release.json'

const sections = [
  {
    title: 'A normal browser first',
    text: 'Tabs, groups, bookmarks, private windows, saved passwords, downloads and PDF viewing. It blocks ads and trackers, with a switch for each site. It can bring your bookmarks and history from Chrome, Firefox and Zen, and it never imports passwords or cookies.',
    image: ['/screens/browser.png', `${brand.name} with a Wikipedia article open and a tab sidebar on the left`],
  },
  {
    title: 'Ask about a page',
    text: 'Summarize a page, have it explained, translate it between Thai and English, or ask a question. Each part of the answer links to the text it came from. It reads the page only when you ask, and leaves out what you typed into forms. A model on your own computer writes the answer, and it can be wrong.',
    image: ['/screens/ask.png', `${brand.name} answering a question about an article, with quotes from the page`],
  },
  {
    title: 'An agent that asks first',
    text: 'The agent is an experiment, and it is off until you turn it on. It works in its own tab, where you can watch and stop it. Before it pays, sends, posts, deletes or shares your details, it stops and shows you a card with the site, the amount and the exact details. No setting turns this off. It does not finish every task.',
  },
]

const limits = [
  'Linux only, on 64-bit Intel and AMD computers. There is no macOS or Windows version.',
  'No sync, no extensions, and no protected video such as Netflix.',
  'The AI features need a separate model file of 5.7 GB, and a graphics card with 8 GB of memory or 16 GB of main memory.',
  'Some sites ask you to prove you are human, or refuse Inset. Inset does not disguise itself.',
  'No outside expert has reviewed its security.',
]

export function Landing() {
  const { version, size, sha256, url } = release
  return (
    <SiteFrame>
      <div className={styles.hero}>
        <h1>A browser that asks before it acts.</h1>
        <p className={styles.lead}>
          {brand.name} is a web browser for Linux. Its AI runs on your own computer, and you approve every payment, message and deletion.
        </p>
        <div className={styles.actions}>
          <a href={url} className={`${button.button} ${button.primary} ${styles.cta}`}>
            Download for Linux
          </a>
          <a href="#demo" className={`${button.button} ${styles.cta}`}>
            See the demo
          </a>
        </div>
        <p className={styles.note}>
          Version {version}, a beta. AppImage, {Math.round(size / 1e6)} MB. No account needed.
        </p>
      </div>
      {sections.map(({ title, text, image }) => (
        <section key={title} className={styles.section}>
          <h2>{title}</h2>
          <p>{text}</p>
          {image && <img className={styles.shot} src={image[0]} alt={image[1]} width={1438} height={898} loading="lazy" />}
        </section>
      ))}
      <section id="demo" className={styles.demo}>
        <h2>Demo of the approval card</h2>
        <p>This is a demo with sample data. It runs in this page, uses no model and buys nothing.</p>
        <iframe className={styles.frame} src="/app?at=pay" title={`${brand.fullName} demo, waiting for approval`} />
        <p>
          <a href="/app">Open the demo in full</a>
        </p>
      </section>
      <section className={styles.section}>
        <h2>Install it</h2>
        <div>
          <ol>
            <li>Download the AppImage.</li>
            <li>
              Check the file: run <code>sha256sum Inset-{version}-x64.AppImage</code> and compare the result with this line.
              <code className={styles.sum}>{sha256}</code>
            </li>
            <li>
              Make it executable with <code>chmod +x Inset-{version}-x64.AppImage</code>, then open it.
            </li>
          </ol>
          <p>
            {brand.name} needs a recent 64-bit Linux system with unprivileged user namespaces, which its sandbox depends on. It checks for signed updates once a day, and you can turn that off.
          </p>
        </div>
      </section>
      <section className={styles.section}>
        <h2>Known limits</h2>
        <ul>
          {limits.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
        </ul>
      </section>
    </SiteFrame>
  )
}
