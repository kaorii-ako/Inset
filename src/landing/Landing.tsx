import { brand } from '../brand.ts'
import button from '../components/Button.module.css'
import styles from './Landing.module.css'

const sections = [
  {
    title: 'What it does',
    text: `You describe a task in your own words, like finding a flight or filling in a form. ${brand.name} opens the sites it needs in a tab you can see, lists each step as it goes, and does only what you asked for. You can stop it at any step.`,
  },
  {
    title: 'What stays on your computer',
    text: "The model will run on your own machine, so your tasks and the pages it reads won't go to a cloud service. There will be no account to create. Sites will still see your visits, and they'll get any details you approve sharing.",
  },
  {
    title: 'How approval works',
    text: `Before it pays, sends, posts, deletes or shares your details, ${brand.name} stops and asks. The card names the site, the amount and the exact details. You have to look at the page before you can approve it, and if you change the page, it asks again. No setting turns this off.`,
  },
]

export function Landing() {
  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <span className={styles.wordmark}>{brand.name}</span>
      </header>
      <main>
        <div className={styles.hero}>
          <h1>A browser that asks before it acts.</h1>
          <p className={styles.lead}>
            {brand.fullName} is being built to do web tasks for you using a model on your own computer. You
            approve every payment, message and deletion.
          </p>
          <a href="/app" className={`${button.button} ${button.primary} ${styles.cta}`}>
            Try the demo
          </a>
          <p className={styles.note}>
            Early prototype with sample data. Linux and macOS versions are in development.
          </p>
        </div>
        <iframe className={styles.frame} src="/app?at=pay" title={`${brand.fullName}, waiting for approval`} />
        {sections.map(({ title, text }) => (
          <section key={title} className={styles.section}>
            <h2>{title}</h2>
            <p>{text}</p>
          </section>
        ))}
      </main>
    </div>
  )
}
