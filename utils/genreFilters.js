export const ELECTRONIC_CHILDREN = [
    { genre: 'house', icon: 'pop', text: 'House' },
    { genre: 'techno', icon: 'pop', text: 'Techno' },
]

export const RELAX_CHILDREN = [
    { genre: 'piano', icon: 'pop', text: 'Piano' },
]

const GENRE_CHILDREN = {
    electronic: ELECTRONIC_CHILDREN,
    relax: RELAX_CHILDREN,
}

// Older saved menus stored these genres as single rows. Keep each choice by
// turning its sub-genres on when the parent genre was on.
export const ensureGenreChildren = (genres) => {
    if (!Array.isArray(genres)) return genres

    for (const genre of genres) {
        const children = GENRE_CHILDREN[genre?.genre]
        if (!children) continue

        if (!Array.isArray(genre.children) || !genre.children.length) {
            const wasActive = !!genre.active
            genre.children = children.map((child) => ({
                ...child,
                active: wasActive,
            }))
        }

        genre.active = genre.children.some((child) => child.active)
    }

    return genres
}

// A sub-genre selection must ask for "relax piano", not every relax track and
// not a bare "piano" tag. Other genres stay single keywords.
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
