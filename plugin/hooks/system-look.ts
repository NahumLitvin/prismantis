const LOOK_FILE = '/Library/Preferences/.GlobalPreferences.plist'

export const lookFile = (home: string): string => `${home}${LOOK_FILE}`

export const isLookFile = (path: string): boolean => path.endsWith(LOOK_FILE)

const DARK_KEY = '_\u0010\u0013AppleInterfaceStyle'

export const isDarkLook = (plist: string): boolean | undefined => (plist.startsWith('bplist') ? plist.includes(DARK_KEY) : undefined)
