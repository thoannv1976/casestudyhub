'use client';

import { useTranslations } from 'next-intl';
import { youtubeVideoId } from '@casestudyhub/shared';

export interface MaterialView {
  id: string;
  fileName: string;
  versionNumber: number;
  contentType: string | null;
  /** Present when the group handed in a link rather than a file. */
  externalUrl: string | null;
}

/**
 * What the group is presenting, for everybody in the room: the deck and the
 * video, from the moment the session starts.
 *
 * A PDF is shown in the page and a link opens in a new tab; a PowerPoint file
 * only downloads, because no browser can draw one. The video plays here, from
 * YouTube's privacy-enhanced player - a private video shows YouTube's own
 * error in the frame, which is the cue to ask the group for a public link.
 */
export function PresentationMaterials({
  deck,
  video,
}: {
  deck: MaterialView | null;
  video: MaterialView | null;
}) {
  const t = useTranslations('session');
  const videoId = video?.externalUrl ? youtubeVideoId(video.externalUrl) : null;
  const linkClass = 'text-brand-600 dark:text-brand-300 font-medium underline';

  return (
    <div className="space-y-6" data-testid="presentation-materials">
      <section className="space-y-3">
        <h3 className="text-sm font-semibold">{t('deckTitle')}</h3>
        {!deck ? (
          <p className="text-muted text-sm">{t('noSlides')}</p>
        ) : deck.externalUrl ? (
          <a
            href={deck.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="deck-link"
            className="bg-brand-600 hover:bg-brand-700 inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium text-white"
          >
            {t('openDeck', { host: deck.fileName })}
          </a>
        ) : deck.contentType === 'application/pdf' ? (
          <>
            <iframe
              src={`/api/submissions/${deck.id}/file?inline=1`}
              title={deck.fileName}
              data-testid="deck-pdf"
              className="h-[70vh] w-full rounded-lg border border-[var(--border-subtle)]"
            />
            <p className="text-sm">
              <a className={linkClass} href={`/api/submissions/${deck.id}/file`}>
                {t('downloadDeck', { name: deck.fileName })}
              </a>
              <span className="text-muted ml-2 text-xs">
                {t('version', { number: deck.versionNumber })}
              </span>
            </p>
          </>
        ) : (
          <>
            <p className="text-sm">
              <a className={linkClass} href={`/api/submissions/${deck.id}/file`}>
                {t('downloadDeck', { name: deck.fileName })}
              </a>
              <span className="text-muted ml-2 text-xs">
                {t('version', { number: deck.versionNumber })}
              </span>
            </p>
            <p className="text-muted text-xs">{t('pptxHint')}</p>
          </>
        )}
      </section>

      {video ? (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">{t('videoTitle')}</h3>
          {videoId ? (
            <div className="aspect-video w-full overflow-hidden rounded-lg">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${videoId}`}
                title={t('videoTitle')}
                data-testid="video-player"
                className="h-full w-full"
                allow="encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          ) : null}
          {video.externalUrl ? (
            <p className="text-sm">
              <a
                className={linkClass}
                href={video.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('openVideo')}
              </a>
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
