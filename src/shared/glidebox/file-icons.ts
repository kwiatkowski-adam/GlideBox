// File icons of the file browser: glyphs of the bundled Nerd Font ('Orca Nerd Font Symbols') with a colour of their
// own. The set follows superfile's (MIT), brighter and with media and design files added.

export const FILE_ICON_FAMILIES = [
  ['code', 'Code and scripts'],
  ['web', 'Web pages and styles'],
  ['data', 'Settings and data'],
  ['document', 'Documents and text'],
  ['image', 'Pictures'],
  ['video', 'Video'],
  ['audio', 'Sound'],
  ['design', 'Design, editing and 3D'],
  ['archive', 'Archives, disks and programs'],
  ['other', 'Everything else']
] as const
export type FileIconFamily = (typeof FILE_ICON_FAMILIES)[number][0]

export type FileIcon = { glyph: string; color: string; family: FileIconFamily | 'folder' }

type Row = readonly [
  family: FileIconFamily,
  code: number,
  color: string,
  endings: string,
  names?: string
]

const FILES: readonly Row[] = [
  ['code', 0xe781, '#f7c948', 'js cjs'],
  ['code', 0xe718, '#8cc84b', 'mjs', '.nvmrc .node-version'],
  ['code', 0xf06e6, '#3b9eff', 'ts mts cts'],
  ['code', 0xe7ba, '#4fd8eb', 'jsx tsx cjsx'],
  ['code', 0xe606, '#4b9fea', 'py pyc pyx pxd whl'],
  ['code', 0xe7a8, '#f08d49', 'rs'],
  ['code', 0xe627, '#5fd7e8', 'go'],
  ['code', 0xe649, '#3aa0ff', 'c'],
  ['code', 0xe646, '#5b8cff', 'cpp cc cxx c++'],
  ['code', 0xf0fd, '#a78bfa', 'h hh hpp hxx'],
  ['code', 0xf031b, '#9b6dff', 'cs'],
  ['code', 0xe738, '#f0883e', 'java jar class'],
  ['code', 0xe634, '#b07cff', 'kt kts'],
  ['code', 0xe755, '#ff6f4f', 'swift'],
  ['code', 0xe711, '#a9b7c6', 'm mm'],
  ['code', 0xe608, '#8f9bff', 'php phtml'],
  ['code', 0xe21e, '#ff5c57', 'rb erb gemspec', 'gemfile rakefile'],
  ['code', 0xe620, '#5c7cfa', 'lua'],
  ['code', 0xe64c, '#2bb7f6', 'dart'],
  ['code', 0xe68a, '#5a9cf8', 'r rmd rdata'],
  ['code', 0xe737, '#ff5f56', 'scala'],
  ['code', 0xe777, '#a074c4', 'hs lhs'],
  ['code', 0xe6a9, '#f7a41d', 'zig'],
  ['code', 0xe624, '#a270ba', 'jl'],
  ['code', 0xf061a, '#ff7844', 'asm s'],
  [
    'code',
    0xf489,
    '#4ee37a',
    'sh bash zsh fish ksh csh awk command',
    '.zshrc .bashrc .zprofile .bash_profile .profile'
  ],
  ['code', 0xf17a, '#4aa8ff', 'bat cmd ps1'],
  ['code', 0xe62b, '#35c759', 'vim vimrc'],
  ['code', 0xf121, '#c792ea', 'jsxbin scpt applescript glsl frag vert wgsl metal'],
  ['web', 0xf13b, '#ff7043', 'html htm xhtml'],
  ['web', 0xf13c, '#4d8dff', 'css less'],
  ['web', 0xe603, '#ff6ba9', 'scss sass'],
  ['web', 0xe6a0, '#41d18a', 'vue'],
  ['web', 0xe697, '#ff5722', 'svelte'],
  ['web', 0xe662, '#f550b0', 'graphql gql'],
  ['data', 0xe60b, '#ffd24a', 'json jsonc json5 jsonl webmanifest'],
  ['data', 0xe8eb, '#ff9f5a', 'yml yaml'],
  ['data', 0xf016a, '#ffb454', 'toml ini'],
  ['data', 0xf05c0, '#5fb3f9', 'xml plist'],
  ['data', 0xe615, '#a3b1c2', 'cfg conf config properties editorconfig'],
  ['data', 0xf462, '#f5dd42', 'env'],
  ['data', 0xf023, '#f2c744', 'lock'],
  ['data', 0xf43d, '#f9c74f', 'key pem crt cer der gpg pfx'],
  ['data', 0xf1c0, '#ff9a3c', 'db sql sqlite sqlite3'],
  ['data', 0xe702, '#ff6b4a', 'gitignore gitattributes gitmodules gitconfig'],
  [
    'data',
    0xf0868,
    '#35b4ff',
    'dockerignore',
    'dockerfile docker-compose.yml compose.yml compose.yaml'
  ],
  [
    'data',
    0xf03d7,
    '#c58bff',
    '',
    'package.json cargo.toml pyproject.toml go.mod brewfile pipfile'
  ],
  ['data', 0xe20f, '#6fb7ff', 'cmake mk', 'makefile justfile'],
  ['data', 0xe69a, '#8f7bff', 'tf'],
  ['document', 0xf48a, '#58b7ff', 'md mdx markdown'],
  ['document', 0xf15c, '#9fc3e6', 'txt rtf text rst', 'readme'],
  ['document', 0xf18d, '#8fa9bf', 'log'],
  ['document', 0xf1c1, '#ff5a4f', 'pdf'],
  ['document', 0xf1c2, '#4a90ff', 'doc docx odt pages gdoc'],
  ['document', 0xf1c3, '#3ecf74', 'xls xlsx csv tsv numbers ods gsheet'],
  ['document', 0xf1c4, '#ff7a3d', 'ppt pptx gslides odp'],
  ['document', 0xf02d, '#8ad64a', 'epub mobi ipynb'],
  ['document', 0xf031, '#f78fb3', 'ttf otf woff woff2 eot'],
  ['document', 0xf0219, '#f2d16b', '', 'license licence license.md license.txt notice'],
  ['document', 0xf073, '#ffcc4d', 'ics'],
  ['document', 0xf0a16, '#7fe0c3', 'srt vtt ass'],
  ['image', 0xf1c5, '#c77dff', 'png jpg jpeg gif webp bmp tif tiff heic heif avif ico'],
  ['image', 0xf030, '#b388ff', 'raw cr2 cr3 nef arw dng orf raf exr hdr dpx'],
  ['image', 0xf0721, '#ffb13b', 'svg eps'],
  [
    'video',
    0xf03d,
    '#ff5d73',
    'mp4 mov m4v mkv webm avi mpg mpeg m2v mts mxf flv ogv vob braw r3d'
  ],
  ['audio', 0xf001, '#ff79c6', 'mp3 wav aac m4a flac ogg opus aif aiff wma mid midi'],
  ['audio', 0xf025, '#ff9e80', 'm4b'],
  ['design', 0xe7b8, '#31a8ff', 'psd psb'],
  ['design', 0xe7b4, '#ff9a00', 'ai ait'],
  ['design', 0xe705, '#b99bff', 'aep aet ffx mogrt'],
  ['design', 0xe86d, '#d291ff', 'prproj prel'],
  ['design', 0xf1122, '#ffb86b', 'drp drt fcpbundle fcpxml edl'],
  ['design', 0xf03d8, '#ff8ad8', 'cube 3dl look lut aco ase'],
  ['design', 0xe766, '#ff9d3b', 'blend'],
  ['design', 0xf01a7, '#ffc078', 'obj fbx glb gltf stl usd usdz usda abc c4d ply 3mf step stp'],
  ['design', 0xf0e7, '#ff4fa3', 'indd idml xd sketch afdesign afphoto'],
  ['design', 0xe7da, '#a259ff', 'fig'],
  ['archive', 0xf410, '#ffca5f', 'zip rar 7z tar gz tgz bz2 xz txz zst lzma'],
  ['archive', 0xf02ca, '#b4c0ce', 'dmg iso img vhd vmdk'],
  ['archive', 0xf0614, '#8fd3ff', 'app pkg exe msi deb rpm apk ipa'],
  ['archive', 0xf471, '#ff8b5e', 'bin o so dylib a dat wasm node pkl onnx gguf safetensors pt']
]

const FOLDERS: readonly (readonly [code: number, color: string, names: string])[] = [
  [0xe5fb, '#ff6b4a', '.git'],
  [0xe5fd, '#b7c4d6', '.github'],
  [0xe5fa, '#ff5f56', 'node_modules .npm'],
  [0xe70c, '#3ea6ff', '.vscode'],
  [0xe5fc, '#ffb86c', 'config .config .claude .glidebox'],
  [0xf0868, '#35b4ff', '.docker'],
  [0xf01c4, '#7aa8ff', 'desktop'],
  [0xf024d, '#4ee3a0', 'downloads'],
  [0xf0c82, '#6cb6ff', 'documents'],
  [0xf024f, '#c77dff', 'pictures images photos'],
  [0xf19fa, '#ff5d73', 'movies videos video footage'],
  [0xf1359, '#ff79c6', 'music audio sounds'],
  [0xf1f8, '#9aa7b5', '.trash']
]

const OTHER: FileIcon = { glyph: '\uf15b', color: '#a9bacb', family: 'other' }
const FOLDER: FileIcon = { glyph: '\uf07b', color: '#7aa8ff', family: 'folder' }
const OPEN_FOLDER: FileIcon = { ...FOLDER, glyph: '\uf07c' }

const words = (text = ''): string[] => text.split(' ').filter(Boolean)
const iconOf = ([family, code, color]: Row): FileIcon => ({
  glyph: String.fromCodePoint(code),
  color,
  family
})

const BY_ENDING = new Map(
  FILES.flatMap((row) => words(row[3]).map((end) => [end, iconOf(row)] as const))
)
const BY_NAME = new Map(
  FILES.flatMap((row) => words(row[4]).map((name) => [name, iconOf(row)] as const))
)
const BY_FOLDER = new Map<string, FileIcon>(
  FOLDERS.flatMap(([code, color, names]) =>
    words(names).map((name): [string, FileIcon] => [
      name,
      { glyph: String.fromCodePoint(code), color, family: 'folder' }
    ])
  )
)

/** 'a.test.ts' gives 'test.ts' and 'ts'; '.env.local' gives 'env.local' and 'local'. */
const endingsOf = (name: string): string[] =>
  name
    .split('.')
    .slice(1)
    .map((_part, i, parts) => parts.slice(i).join('.'))

const firstOf = <T>(map: ReadonlyMap<string, T>, keys: readonly string[]): T | undefined =>
  map.get(keys.find((key) => map.has(key)) ?? '')

export type OwnFileIcon = { glyph?: string; color?: string }

/**
 * The `files.iconTypes` setting: 'psd=#31a8ff, blend=orange, makefile=\ue20f #6fb7ff'. Each names an ending or a whole
 * file name, then a Nerd Font character, a colour, or both.
 */
export function readIconTypes(setting: string): ReadonlyMap<string, OwnFileIcon> {
  return new Map(
    setting.split(',').flatMap((part) => {
      const at = part.indexOf('=')
      const name = part
        .slice(0, at)
        .trim()
        .toLowerCase()
        .replace(/^\*?\.(?=\w+$)/, '')
      const values = part.slice(at + 1).split(/\s+/)
      const color = values.find((value) => /^(#[\da-f]{3,8}|[a-z]+)$/i.test(value))
      const glyph = values.find((value) => /^[^\0-\x7f]+$/.test(value))
      return at > 0 && name && (color || glyph) ? [[name, { glyph, color }] as const] : []
    })
  )
}

/** The icon for a file or folder; `own` holds what the user set for single types. */
export function fileIcon(
  name: string,
  kind: { directory: boolean; open?: boolean },
  own?: ReadonlyMap<string, OwnFileIcon>
): FileIcon & { own?: OwnFileIcon } {
  const lower = name.toLowerCase()
  if (kind.directory) {
    return BY_FOLDER.get(lower) ?? (kind.open ? OPEN_FOLDER : FOLDER)
  }
  const endings = endingsOf(lower)
  // Dockerfile.dev and .env.production are still what their first part says.
  const stem = /^(?:dockerfile|makefile|\.env)(?=\.)/.exec(lower)?.[0].replace('.', '')
  const icon =
    BY_NAME.get(lower) ??
    (stem ? (BY_NAME.get(stem) ?? BY_ENDING.get(stem)) : undefined) ??
    firstOf(BY_ENDING, endings) ??
    OTHER
  return { ...icon, own: own && firstOf(own, [lower, ...(stem ? [stem] : []), ...endings]) }
}
