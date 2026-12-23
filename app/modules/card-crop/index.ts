// Step 7: the card photo work on the phone (CoreImage and Vision; see ios/CardImaging.swift).
// cropCard finds the card or slab (or uses corners I dragged), straightens it and checks it for
// glare. mergeGlare fills the first photo's glare from a second photo of the same card, taken at
// a slight tilt: every pixel comes from one of my two photos, nothing is painted in.
// Each returns a 1568 px JPEG for Claude and a 1200 px one for the card's art.
import { requireNativeModule } from 'expo-modules-core';

/** [x, y] x4, 0...1 from the photo's top-left: top-left, top-right, bottom-right, bottom-left. */
export type Corners = number[];

export type CroppedCard = {
  found: boolean;          // false: nothing found, so a centered crop at card shape was used
  kind: 'raw' | 'slab';    // from the shape found (a slab is taller than a card)
  corners: Corners;        // the corners used, to adjust by hand
  photoWidth: number;      // the photo's size, upright
  photoHeight: number;
  glare: number;           // share of the card covered by glare, 0...1
  hasGlare: boolean;       // enough to ask for a second photo
  readBase64: string;      // 1568 px on the long side, for read-card
  artUri: string;          // file:// URI, 1200 px on the long side, to show on screen
  artBase64: string;       // the same 1200 px picture, to upload to storage
  width: number;           // art size in pixels
  height: number;
  detail: string;          // what was found or done, for the dev log
  filled?: number;         // mergeGlare: share of the card filled from the second photo
  leftover?: number;       // mergeGlare: glare in both photos, so it stays
  linedUp?: boolean;       // mergeGlare: false when the photos didn't match around the glare (nothing filled)
};

const CardCrop = requireNativeModule<{
  cropCard(uri: string, corners: Corners | null): Promise<CroppedCard>;
  mergeGlare(firstUri: string, firstCorners: Corners | null, secondUri: string, secondCorners: Corners | null): Promise<CroppedCard>;
}>('CardCrop');

export function cropCard(uri: string, corners?: Corners): Promise<CroppedCard> {
  return CardCrop.cropCard(uri, corners ?? null);
}

export function mergeGlare(firstUri: string, secondUri: string, firstCorners?: Corners): Promise<CroppedCard> {
  return CardCrop.mergeGlare(firstUri, firstCorners ?? null, secondUri, null);
}
