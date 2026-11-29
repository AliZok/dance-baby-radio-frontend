export const ELECTRONIC_CHILDREN = [
    { genre: 'house', icon: 'pop', text: 'House' },
    { genre: 'techno', icon: 'pop', text: 'Techno' },
]

export const RELAX_CHILDREN = [
    { genre: 'piano', icon: 'pop', text: 'Piano' },
    { genre: 'ambient', icon: 'pop', text: 'Ambient' },
]

const GENRE_CHILDREN = {
    electronic: ELECTRONIC_CHILDREN,
    relax: RELAX_CHILDREN,
}

// Older saved menus stored these genres as single rows. Keep each choice by
// turning its sub-genres on when the parent genre was on. Newly introduced
// sub-genres start off, while an active parent stays active independently.
export const ensureGenreChildren = (genres) => {
    if (!Array.isArray(genres)) return genres

    for (const genre of genres) {
        const children = GENRE_CHILDREN[genre?.genre]
        if (!children) continue

        const existingChildren = Array.isArray(genre.children) ? genre.children : []
        if (!existingChildren.length) {
            const wasActive = !!genre.active
            genre.children = children.map((child) => ({
                ...child,
                active: wasActive,
            }))
        } else {
            for (const child of children) {
                const exists = existingChildren.some((existing) => existing?.genre === child.genre)
                if (!exists) existingChildren.push({ ...child, active: false })
            }
            genre.children = existingChildren
        }

        genre.active = !!genre.active || genre.children.some((child) => child.active)
    }

    return genres
}

// Active sub-genres use combined tags such as "relax piano", not a bare
// "piano" tag. With no active sub-genre, an active parent uses its broad name.
export const buildGenreFilters = (genres) => {
    const filters = []

    for (const genre of genres || []) {
        if (!genre?.active) continue

        if (Array.isArray(genre.children) && genre.children.length) {
            const parent = String(genre.genre || '').trim()
            const activeChildren = genre.children.filter((child) => child?.active)

            if (!activeChildren.length) {
                if (parent) filters.push(parent)
                continue
            }

            for (const child of activeChildren) {
                const name = String(child.genre || '').trim()
                if (!parent || !name) continue
                // Catalogue tags use both orders ("electronic house" and
                // "house electronic"). The RPC matches the phrase as written.
                filters.push(`${parent} ${name}`)
                filters.push(`${name} ${parent}`)
            }
            continue
        }

        if (genre.genre) filters.push(genre.genre)
    }

    return filters
}
