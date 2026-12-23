export function installPageReader() {
  const scope = globalThis as unknown as Record<string, unknown>
  if (scope.insetReader) return

  const refs = new WeakMap<Element, number>()
  const elements = new Map<number, WeakRef<Element>>()
  let next = 1

  const clean = (text: string | null | undefined, max = 160) => {
    const flat = (text ?? '').replace(/\s+/g, ' ').trim()
    return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
  }

  const refOf = (el: Element) => {
    let ref = refs.get(el)
    if (!ref) {
      ref = next++
      refs.set(el, ref)
      elements.set(ref, new WeakRef(el))
    }
    return ref
  }

  const visible = (el: Element) =>
    el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
    !el.closest('[aria-hidden="true"], [inert]')

  const isField = (el: Element): el is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
    el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement

  const byIds = (ids: string | null, root: Node) =>
    (ids ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .map((id) => (root as Document).getElementById?.(id)?.textContent ?? '')
      .join(' ')

  const labelText = (el: HTMLElement) => {
    const labels = isField(el) ? [...(el.labels ?? [])] : []
    return labels
      .map((label) => {
        const copy = label.cloneNode(true) as HTMLElement
        for (const inner of copy.querySelectorAll('input, select, textarea, button')) inner.remove()
        return copy.textContent
      })
      .join(' ')
  }

  const nameOf = (el: HTMLElement): string => {
    const field = isField(el)
    const input = el instanceof HTMLInputElement
    const pressable = input && ['submit', 'button', 'reset', 'image'].includes(el.type)
    return (
      clean(byIds(el.getAttribute('aria-labelledby'), el.getRootNode())) ||
      clean(el.getAttribute('aria-label')) ||
      clean(labelText(el)) ||
      (pressable ? clean(el.value || el.alt || 'Submit') : '') ||
      (field || el.isContentEditable ? '' : clean(el.innerText)) ||
      clean([...el.querySelectorAll('img[alt], svg title')].map((x) => x.getAttribute('alt') ?? x.textContent).join(' ')) ||
      clean(el.getAttribute('placeholder')) ||
      clean(el.getAttribute('title')) ||
      (field ? clean(el.name) : '')
    )
  }

  const secretWords =
    /pass(word|code|phrase)\b|passwor[dt]|kennwort|mot de passe|contraseña|\bsenha\b|пароль|パスワード|密码|密碼|비밀번호|\bcvv2?\b|\bcvc2?\b|\bcsc\b|security code|card.?(number|no\b|num)|\bccnum|\bcc-?(num|csc|exp)|\botp\b|one.?time.?(code|pass)|verification code|\b2fa\b|\bpin( code)?\b|expiry|expiration date|รหัสผ่าน|หมายเลขบัตร|เลขบัตรเครดิต|รหัส otp/i

  const isEditable = (el: Element): el is HTMLElement => el instanceof HTMLElement && el.isContentEditable
  const everSecret = new WeakSet<Element>()

  const isSecret = (el: Element) => {
    if (everSecret.has(el)) return true
    const secret = looksSecret(el)
    if (secret) everSecret.add(el)
    return secret
  }

  const looksSecret = (el: Element) => {
    if (!isField(el) && !isEditable(el)) return false
    if (el instanceof HTMLInputElement && ['checkbox', 'radio', 'submit', 'button'].includes(el.type)) return false
    const auto = el.getAttribute('autocomplete') ?? ''
    if (el instanceof HTMLInputElement && el.type === 'password') return true
    if (/(^|\s)(cc-|one-time-code|current-password|new-password)/.test(auto)) return true
    const words = [isField(el) ? el.name : '', el.id, nameOf(el as HTMLElement), el.getAttribute('placeholder')].join(' ')
    return secretWords.test(words.replace(/[_-]/g, ' ')) || secretWords.test(words)
  }

  const inputRoles: Record<string, string> = {
    checkbox: 'checkbox',
    radio: 'radio',
    submit: 'button',
    button: 'button',
    reset: 'button',
    image: 'button',
  }
  const ariaRoles = new Set([
    'button', 'link', 'checkbox', 'radio', 'switch', 'tab', 'menuitem', 'menuitemcheckbox', 'menuitemradio',
    'option', 'combobox', 'textbox', 'searchbox', 'spinbutton',
  ])

  const roleOf = (el: Element): string | undefined => {
    if (el instanceof HTMLInputElement) {
      if (el.type === 'hidden' || el.type === 'file') return undefined
      return inputRoles[el.type] ?? (['date', 'time', 'datetime-local', 'month', 'week'].includes(el.type) ? el.type : 'textbox')
    }
    if (el instanceof HTMLSelectElement) return 'select'
    if (el instanceof HTMLTextAreaElement) return 'textbox'
    if (el instanceof HTMLButtonElement) return 'button'
    if (el instanceof HTMLAnchorElement && el.href) return 'link'
    if (el.tagName === 'SUMMARY') return 'button'
    const role = el.getAttribute('role') ?? ''
    if (ariaRoles.has(role)) return role
    if (el instanceof HTMLElement && el.isContentEditable && !el.parentElement?.isContentEditable) return 'textbox'
    return undefined
  }

  const stateOf = (el: Element, role: string) => {
    const parts: string[] = []
    if (el instanceof HTMLSelectElement) {
      parts.push(`= "${clean(el.selectedOptions[0]?.text)}"`)
      const options = [...el.options].slice(0, 30).map((option) => clean(option.text, 60))
      parts.push(`options: ${options.join(' / ')}${el.options.length > 30 ? ' / …' : ''}`)
    } else if (['checkbox', 'radio', 'switch', 'menuitemcheckbox', 'menuitemradio'].includes(role)) {
      const on = el instanceof HTMLInputElement ? el.checked : el.getAttribute('aria-checked') === 'true'
      parts.push(on ? '(on)' : '(off)')
    } else if (isField(el) && role !== 'button') {
      parts.push(el.value ? `= "${clean(el.value, 300)}"` : '(empty)')
      if (el.required) parts.push('(required)')
    } else if (role === 'textbox' && el instanceof HTMLElement) {
      parts.push(el.innerText.trim() ? `= "${clean(el.innerText, 300)}"` : '(empty)')
    }
    if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') parts.push('(disabled)')
    if (el.getAttribute('aria-expanded')) parts.push(el.getAttribute('aria-expanded') === 'true' ? '(open)' : '(closed)')
    if (el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-current')) parts.push('(current)')
    return parts.join(' ')
  }

  const proxyFor = (el: Element): Element | undefined => {
    if (visible(el) && el.getClientRects().length) return el
    if (el instanceof HTMLInputElement && ['checkbox', 'radio'].includes(el.type)) {
      return [...(el.labels ?? [])].find((label) => visible(label))
    }
    return undefined
  }

  const read = () => {
    const lines: { text: string; y: number }[] = []
    const found: { ref: number; role: string }[] = []
    const secrets: { label: string; filled: boolean }[] = []
    let current: string[] = []
    let y = 0

    const flush = (el: Element) => {
      const text = current.join(' ').replace(/\s+/g, ' ').replace(/^(\| )+|( \|)+$/g, '').trim()
      if (text) lines.push({ text: text.length > 600 ? `${text.slice(0, 599)}…` : text, y })
      current = []
      y = el.getBoundingClientRect().top + scrollY
    }

    const walk = (node: Node) => {
      if (node instanceof Text) {
        const text = node.data.replace(/\s+/g, ' ').trim()
        if (text) current.push(text)
        return
      }
      if (!(node instanceof Element)) return
      if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HEAD|OBJECT|EMBED|VIDEO|AUDIO|CANVAS)$/.test(node.tagName)) return
      if (/^(timer|marquee)$/.test(node.getAttribute('role') ?? '')) return
      if (isSecret(node)) {
        if (!visible(node)) return
        const label = nameOf(node as HTMLElement)
        const filled = !!(isField(node) ? node.value : (node as HTMLElement).innerText.trim())
        secrets.push({ label: label || 'Private field', filled })
        current.push(`(private field "${label}": only the person can fill this in${filled ? '; it is filled in' : ''})`)
        return
      }
      const role = roleOf(node)
      if (role) {
        if (!proxyFor(node)) return
        const ref = refOf(node)
        found.push({ ref, role })
        current.push([`[${ref}]`, role, `"${nameOf(node as HTMLElement)}"`, stateOf(node, role)].filter(Boolean).join(' '))
        if (role === 'option' || role === 'menuitem') flush(node)
        return
      }
      if (node.tagName === 'IFRAME') {
        if (visible(node)) current.push('(embedded frame, not read)')
        return
      }
      if (node.tagName === 'IMG') {
        if (visible(node) && node.getAttribute('alt')) current.push(`(image: ${clean(node.getAttribute('alt'))})`)
        return
      }
      const style = getComputedStyle(node)
      if (style.display !== 'contents' && !visible(node)) return
      if (node instanceof HTMLLabelElement && node.control && roleOf(node.control)) {
        for (const child of node.querySelectorAll('input, select, textarea, button')) walk(child)
        return
      }
      const cell = style.display === 'table-cell'
      const block = !cell && !/^(inline|contents|ruby)/.test(style.display)
      if (block) flush(node)
      const heading = /^H([1-6])$/.exec(node.tagName)?.[1] ?? (node.getAttribute('role') === 'heading' ? '2' : '')
      if (heading) current.push('#'.repeat(Number(heading)))
      if (cell && current.length) current.push('|')
      const slot = node instanceof HTMLSlotElement ? node.assignedNodes() : []
      for (const child of slot.length ? slot : (node.shadowRoot ?? node).childNodes) walk(child)
      if (block) flush(node)
    }

    for (const el of document.querySelectorAll('input[type=password]')) everSecret.add(el)
    walk(document.body ?? document.documentElement)
    flush(document.documentElement)
    const text = lines.map((line) => line.text)
    let hash = 5381
    for (const char of `${location.href}\n${text.join('\n')}`) hash = (hash * 33 + char.codePointAt(0)!) >>> 0
    const first = lines.findIndex((line) => line.y >= scrollY - 40)
    return {
      url: location.href,
      title: clean(document.title),
      lines: text,
      first: Math.max(0, first),
      controls: found,
      secrets,
      hash: `${hash}-${text.length}`,
    }
  }

  const get = (ref: number): HTMLElement => {
    const el = elements.get(ref)?.deref()
    if (!el?.isConnected) throw new Error(`Element ${ref} is no longer on the page`)
    if (isSecret(el)) throw new Error('Only the person can use this field')
    if ((el as HTMLButtonElement).disabled) throw new Error(`"${nameOf(el as HTMLElement)}" is disabled`)
    return el as HTMLElement
  }

  const money = /(?:[฿$€£¥]|THB|USD|EUR|GBP|JPY)\s?\d[\d,.]*\d|\d[\d,.]*\d?\s?(?:[฿$€£¥]|THB|USD|EUR|GBP|JPY|บาท)/i

  const ownOf = <Type extends Element, Key extends keyof Type & string>(type: { prototype: Type }, key: Key, el: Type): Type[Key] =>
    Object.getOwnPropertyDescriptor(type.prototype, key)!.get!.call(el)

  const describe = (ref: number) => {
    const el = get(ref)
    const form = isField(el) || el instanceof HTMLButtonElement ? el.form : el.closest('form')
    const button = el.closest<HTMLElement>('button, input')
    const submits = !!form && !!button && ['submit', 'image'].includes((button as HTMLButtonElement).type)
    const block = el.closest('tr, li, article, [role=row], [role=listitem], fieldset, dialog, [role=dialog]')
    const around = block ?? form ?? el.parentElement
    const label = nameOf(el)
    const totals = [...(form ? Element.prototype.querySelectorAll.call(form, 'tr, li, p, dl > div, div') : [])]
      .filter((x) => x.childElementCount < 6 && /\b(total|amount due|to pay)\b|ยอดรวม|รวมทั้งสิ้น/i.test(x.textContent ?? ''))
      .map((x) => money.exec(clean((x as HTMLElement).innerText, 200))?.[0])
    const pageTotals = [...document.querySelectorAll('tr, li, p, dl > div, div')]
      .filter((x) => x.childElementCount < 6 && /\b(total|amount due|to pay)\b|ยอดรวม|รวมทั้งสิ้น/i.test(x.textContent ?? ''))
      .map((x) => money.exec(clean((x as HTMLElement).innerText, 200))?.[0])
    const fields = !form
      ? []
      : [...ownOf(HTMLFormElement, 'elements', form)].flatMap((field) => {
          if (field === button && field instanceof HTMLButtonElement) {
            return [{ name: field.name, label: nameOf(field), value: field.name ? field.value : '', shown: '', hidden: true, secret: false }]
          }
          if (!isField(field) || field.matches(':disabled')) return []
          if (field instanceof HTMLInputElement) {
            if (['submit', 'button', 'reset', 'image', 'file'].includes(field.type) && field !== button) return []
            if (['checkbox', 'radio'].includes(field.type) && !field.checked) return []
          }
          if (!field.name && !field.value) return []
          const secret = isSecret(field)
          const hidden = field instanceof HTMLInputElement && field.type === 'hidden'
          const shown = field instanceof HTMLSelectElement ? clean(field.selectedOptions[0]?.text) : ''
          return [
            {
              name: field.name,
              label: nameOf(field) || field.name,
              value: secret ? (field.value ? 'filled' : '') : field.value,
              shown,
              hidden,
              secret,
            },
          ]
        })
    const method = (button?.getAttribute('formmethod') ?? (form && Element.prototype.getAttribute.call(form, 'method')) ?? 'get').toLowerCase()
    const action = !form
      ? ''
      : button?.getAttribute('formaction')
        ? (button as HTMLButtonElement).formAction
        : ownOf(HTMLFormElement, 'action', form)
    return {
      ref,
      role: roleOf(el) ?? '',
      name: label,
      context: clean(around ? ownOf(HTMLElement, 'innerText', around as HTMLElement) : '', 200),
      amount: (money.exec(label)?.[0] ?? totals.findLast(Boolean) ?? pageTotals.findLast(Boolean) ?? '').trim(),
      submits,
      method: submits || isField(el) ? method : '',
      target: submits || isField(el) ? action : el instanceof HTMLAnchorElement ? el.href : '',
      fields,
    }
  }

  const deepest = (x: number, y: number) => {
    let el = document.elementFromPoint(x, y)
    while (el?.shadowRoot) {
      const inner = el.shadowRoot.elementFromPoint(x, y)
      if (!inner || inner === el) break
      el = inner
    }
    return el
  }

  const locate = (ref: number) => {
    const el = get(ref)
    const target = proxyFor(el)
    if (!target) throw new Error(`"${nameOf(el)}" is not visible`)
    if (el instanceof HTMLAnchorElement) el.target = '_self'
    target.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
    let cover: Element | null = null
    for (const rect of target.getClientRects()) {
      for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.5], [0.75, 0.5], [0.5, 0.25], [0.5, 0.75]] as const) {
        const x = rect.left + rect.width * fx
        const y = rect.top + rect.height * fy
        const hit = deepest(x, y)
        const inside = hit && (target.contains(hit) || hit.closest('label') === target)
        const nested = hit?.closest('a[href], button, input, select, textarea, [role=button]')
        if (inside && (!nested || nested === el || nested === target || nested.contains(el))) return { x, y }
        cover = hit ?? cover
      }
    }
    throw new Error(`"${nameOf(el)}" is covered by ${cover ? `"${clean((cover as HTMLElement).innerText, 60)}"` : 'something else'}`)
  }

  const setValue = (el: HTMLElement, value: string) => {
    ;(el as HTMLInputElement).value = value
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }

  const focus = (ref: number, text: string | null) => {
    const el = get(ref)
    el.scrollIntoView({ block: 'center', behavior: 'instant' })
    if (text === null) {
      el.focus()
      return true
    }
    if (el instanceof HTMLInputElement && ['date', 'time', 'datetime-local', 'month', 'week', 'color', 'range'].includes(el.type)) {
      setValue(el, text)
      if (!el.value) throw new Error(`"${nameOf(el)}" needs ${el.type === 'date' ? 'YYYY-MM-DD' : el.type === 'time' ? 'HH:MM' : el.type}`)
      return true
    }
    if (roleOf(el) !== 'textbox' && !['searchbox', 'combobox', 'spinbutton'].includes(roleOf(el) ?? '')) {
      throw new Error(`"${nameOf(el)}" is not a text field`)
    }
    el.focus()
    if (isField(el) && !(el instanceof HTMLSelectElement)) el.select()
    else getSelection()?.selectAllChildren(el)
    return false
  }

  const choose = (ref: number, option: string) => {
    const el = get(ref)
    if (!(el instanceof HTMLSelectElement)) throw new Error(`"${nameOf(el)}" is not a list to choose from`)
    const wanted = clean(option).toLowerCase()
    const options = [...el.options]
    const match =
      options.find((x) => clean(x.text).toLowerCase() === wanted || x.value.toLowerCase() === wanted) ??
      options.find((x) => clean(x.text).toLowerCase().includes(wanted))
    if (!match) throw new Error(`"${option}" is not one of the options`)
    setValue(el, match.value)
  }

  scope.insetReader = { read, describe, locate, focus, choose }
}
