// Which build this is and where its source lives, for every surface that says so.

export const REPO_URL = 'https://github.com/hyperb1iss/hyperbliss.tech'
/** Short commit of this deploy (set in next.config.mjs), or empty in a local build. */
export const COMMIT = process.env.NEXT_PUBLIC_COMMIT ?? ''
/** The tree this build came from, or the repository when the commit is unknown. */
export const SOURCE_URL = COMMIT ? `${REPO_URL}/tree/${COMMIT}` : REPO_URL
