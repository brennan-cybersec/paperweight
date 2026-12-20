// Finds the card in a photo (Apple Vision), straightens it, and returns two JPEGs:
// a 1568 px one for Claude, and a 600 px one for the card's art.
// Same method as scripts/crop-card-art.swift, which cropped all 26 test photos cleanly.
import { requireNativeModule } from 'expo-modules-core';

export type CroppedCard = {
  found: boolean;          // false: no card found, so a centered crop at card shape was used
  readBase64: string;      // 1568 px on the long side, for read-card
  artUri: string;          // file:// URI, 600 px on the long side, to show on screen
  artBase64: string;       // the same 600 px picture, to upload to storage
  width: number;           // art size in pixels
  height: number;
  detail: string;          // what Vision found, for the dev log
};

const CardCrop = requireNativeModule<{ cropCard(uri: string): Promise<CroppedCard> }>('CardCrop');

export function cropCard(uri: string): Promise<CroppedCard> {
  return CardCrop.cropCard(uri);
}
