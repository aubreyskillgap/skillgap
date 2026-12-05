/**
 * SHARE-02: the safe subset returned by `GET /contests/:id/preview`.
 *
 * Mirrors the API's hand-built preview payload (06-01) — never the full
 * contest row. No participant financial fields, referee, hiddenBy, votes, chat,
 * or host credential/contact fields.
 */
export interface ContestPreviewCategory {
  id: string;
  name: string;
  image: string | null;
}

export interface ContestPreviewHost {
  username: string;
  image: string | null;
}

export interface ContestPreview {
  id: string;
  category: ContestPreviewCategory | null;
  stake: number;
  state: string;
  settled: boolean;
  isOpen: boolean;
  host: ContestPreviewHost;
  participantCount: number;
  imageUrl: string | null;
}
