export function readPage(): string[] {
  const fields = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [role="combobox"]'
  const never = `${fields}, datalist, output, script, style, noscript, template, svg, canvas, iframe, object, embed, [aria-hidden="true"]`
  const blocks = 'tr, p, li, h1, h2, h3, h4, h5, h6, dt, dd, blockquote, pre, figcaption, caption, summary'
  const searches = /^(q|query|s|search|keyword)$/i
  const typed = [...document.querySelectorAll<HTMLInputElement>(fields)]
    .filter((field) => !/^(search|checkbox|radio|submit|button|reset|range|color)$/.test(field.type) && !(field.name && searches.test(field.name)))
    .map((field) => (field.value ?? field.textContent ?? '').trim())
    .filter((value) => value.length >= 4)
    .sort((a, b) => b.length - a.length)
  const isCard = (digits: string) => {
    let sum = 0
    for (let i = 0; i < digits.length; i++) {
      const digit = Number(digits[digits.length - 1 - i]) * (i % 2 ? 2 : 1)
      sum += digit > 9 ? digit - 9 : digit
    }
    return digits.length >= 13 && digits.length <= 19 && sum % 10 === 0
  }
  const clean = (text: string) => {
    const hidden = typed.reduce((all, value) => all.replaceAll(value, '[hidden]'), text)
    return hidden.replace(/\d(?:[ -]?\d){12,18}/g, (run) => (isCard(run.replace(/\D/g, '')) ? '[hidden]' : run))
  }
  const seen = new Map<Element, string>()
  const home = new Map<Element, Element | null>()
  const homeOf = (el: Element): Element | null => {
    if (home.has(el)) return home.get(el)!
    const inline = /^(inline|contents|ruby)/.test(getComputedStyle(el).display) && el !== document.body
    const found = el.closest(never) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? null : (el.closest(blocks) ?? (inline && el.parentElement ? homeOf(el.parentElement) : el))
    home.set(el, found)
    return found
  }
  const collect = (root: Element) => {
    seen.clear()
    let lastBox: Element | null = null
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue ?? ''
      const el = text.trim() && node.parentElement
      const block = el && homeOf(el)
      if (!block) continue
      const box = el.closest('td, th')
      const cell = block.tagName === 'TR' && seen.has(block) && box !== lastBox ? ' | ' : ''
      lastBox = box
      seen.set(block, (seen.get(block) ?? '') + cell + text)
    }
    return [...seen].map(([el, text]) => [el, clean(text.replace(/\s+/g, ' ').trim())] as const).filter(([, text]) => text.length > 1)
  }
  const main = document.querySelector('main, [role="main"], article')
  const inMain = main ? collect(main) : []
  const found = inMain.reduce((sum, [, text]) => sum + text.length, 0) >= 400 ? inMain : collect(document.body)
  ;(globalThis as { insetPassages?: Element[] }).insetPassages = found.map(([el]) => el)
  return found.map(([, text]) => text.slice(0, 4000))
}

export function showPassage(index: number, text: string): boolean {
  const el = (globalThis as { insetPassages?: Element[] }).insetPassages?.[index]
  const start = text.split('[hidden]')[0]!.split(' | ')[0]!.slice(0, 20)
  if (!el?.isConnected || !(el.textContent ?? '').replace(/\s+/g, ' ').includes(start)) return false
  el.scrollIntoView({ block: 'center' })
  getSelection()?.selectAllChildren(el)
  return true
}
