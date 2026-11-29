export const ELECTRONIC_CHILDREN = [
    { genre: 'house', icon: 'pop', text: 'House' },
    { genre: 'techno', icon: 'pop', text: 'Techno' },
]

// Older saved menus stored Electronic as a single row. Keep that choice by
// turning both sub-genres on when Electronic itself was on.
export const ensureElectronicChildren = (genres) => {
    if (!Array.isArray(genres)) return genres

    const electronic = genres.find((genre) => genre?.genre === 'electronic')
    if (!electronic) return genres

    if (!Array.isArray(electronic.children) || !electronic.children.length) {
        const wasActive = !!electronic.active
        electronic.children = ELECTRONIC_CHILDREN.map((child) => ({
            ...child,
            active: wasActive,
        }))
    }

    electronic.active = electronic.children.some((child) => child.active)
    return genres
}

// A House-only selection must ask for "electronic house", not every electronic
// track and not a bare "house" tag. Techno works the same way. Other genres
// stay single keywords.
export const buildGenreFilters = (genres) => {
    const filters = []

    for (const genre of genres || []) {
        if (Array.isArray(genre?.children) && genre.children.length) {
            const parent = String(genre.genre || '').trim()
            for (const child of genre.children) {
                if (!child?.active) continue
                const name = String(child.genre || '').trim()
                if (!parent || !name) continue
                // Catalogue tags use both orders ("electronic house" and
                // "house electronic"). The RPC matches the phrase as written.
                filters.push(`${parent} ${name}`)
                filters.push(`${name} ${parent}`)
            }
            continue
        }

        if (genre?.active && genre.genre) filters.push(genre.genre)
    }

    return filters
}
