export function slugify(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64)
}

export function uniqueSlug(value: string, existingKeys: Iterable<string>) {
  const existing = new Set(existingKeys)
  const slug = slugify(value)
  const base = slug.length === 0 ? 'entity' : slug.length === 1 ? `${slug}-item` : slug
  if (!existing.has(base)) return base

  for (let suffix = 2; ; suffix += 1) {
    const ending = `-${suffix}`
    const candidate = `${base.slice(0, 64 - ending.length)}${ending}`
    if (!existing.has(candidate)) return candidate
  }
}
