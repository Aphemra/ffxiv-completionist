export interface GameAsset {
  path: string;
  version: string;
}

export function assetKey({ version, path }: GameAsset) {
  return `${version}/${path}`;
}

export function remoteAssetUrl({ version, path }: GameAsset) {
  const query = new URLSearchParams({ path, format: 'png', version });
  return `https://v2.xivapi.com/api/asset?${query}`;
}
