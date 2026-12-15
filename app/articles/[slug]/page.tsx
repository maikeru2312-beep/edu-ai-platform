import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getPublishedArticleSlugs, getArticle, getArticlesByCategory } from '@/lib/articles';
import { getSiteUrl } from '@/lib/site';
import CategoryBadge from '@/components/CategoryBadge';
import ChifuyuProfileCard from '@/components/ChifuyuProfileCard';
import EditorialPolicy from '@/components/EditorialPolicy';
import AdSenseScript from '@/components/AdSenseScript';
import ArticleReferences from '@/components/ArticleReferences';
import ArticleExperienceNote from '@/components/ArticleExperienceNote';
import ArticleBody from '@/components/ArticleBody';
import ArticleToc, { extractToc } from '@/components/ArticleToc';
import ArticleJourneyNav from '@/components/ArticleJourneyNav';
import { getPrimaryJourneyPosition } from '@/lib/reader-journeys';

export function generateStaticParams() {
  return getPublishedArticleSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const article = await getArticle(slug);
    return {
      title: article.title,
      description: article.description,
      alternates: {
        canonical: `/articles/${slug}`,
      },
      openGraph: {
        type: 'article',
        url: `/articles/${slug}`,
        title: article.title,
        description: article.description,
        ...(article.publishedAt && { publishedTime: article.publishedAt }),
        ...(article.updatedAt && { modifiedTime: article.updatedAt }),
      },
      twitter: {
        card: 'summary_large_image',
        title: article.title,
        description: article.description,
      },
    };
  } catch {
    return { title: '記事が見つかりません' };
  }
}

export default async function ArticleDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let article;
  try {
    article = await getArticle(slug);
  } catch {
    notFound();
  }

  // 読者ジャーニーに属する記事は、同カテゴリの新着ではなくジャーニーの中での位置を出す
  // （順番のあるものは前後の段、選ぶものは起点と選択肢、状況で選ぶものは条件つきのほかの記事）。
  // 属さない記事だけ、従来の関連記事に戻す。
  const journeyPosition = getPrimaryJourneyPosition(slug);
  const relatedArticles = journeyPosition
    ? []
    : getArticlesByCategory(article.category)
        .filter((a) => a.slug !== slug)
        .slice(0, 3);

  // Article の構造化データ。運営者は匿名の個人のため、author は個人名ではなく
  // サイト名の Organization として表す（About・運営者情報の開示方針と一致させる）。
  const siteUrl = getSiteUrl();
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt ?? article.publishedAt,
    inLanguage: 'ja',
    mainEntityOfPage: `${siteUrl}/articles/${slug}`,
    author: { '@type': 'Organization', name: '教育DXナビ', url: `${siteUrl}/operator` },
    publisher: { '@type': 'Organization', name: '教育DXナビ', url: siteUrl },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <AdSenseScript />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      <nav aria-label="パンくずリスト" className="text-sm text-gray-500 mb-6 flex items-center gap-2 flex-wrap">
        <Link href="/" className="hover:text-blue-600">
          ホーム
        </Link>
        <span>/</span>
        <Link href="/articles" className="hover:text-blue-600">
          記事一覧
        </Link>
        <span>/</span>
        <span className="text-gray-700 line-clamp-1">{article.title}</span>
      </nav>

      <header className="mb-10">
        <div className="mb-3">
          <CategoryBadge category={article.category} linked />
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 leading-tight mb-4">
          {article.title}
        </h1>
        {article.slug === "individual-plan-three-viewpoint-evaluation" && (
          <section className="mb-5 rounded-xl border-2 border-teal-700 bg-teal-50 p-3 sm:p-5" aria-labelledby="three-viewpoint-quick-title">
          <p className="text-sm font-semibold text-teal-900">先に結論</p>
          <h2 className="mt-1 text-base font-bold leading-snug text-gray-900 sm:text-lg" id="three-viewpoint-quick-title">三観点で捉えることと、評価欄を三つに分けることは別です。</h2>
          <p className="mt-2 text-sm leading-relaxed text-gray-700">個別の指導計画の三欄は、国が全国一律に定めたものではありません。所属校・設置者の様式を確認してください。</p>
          <div className="mt-3 flex flex-wrap gap-2"><a className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-teal-700 bg-white px-3 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-800" href="#%E6%9E%B6%E7%A9%BA%E4%BE%8B%EF%BC%9A%E5%90%8C%E3%81%98%E7%9B%AE%E6%A8%99%E3%82%92%E3%80%81%E6%AC%84%E3%81%AE%E5%BD%A22%E9%80%9A%E3%82%8A%E3%81%A7%E6%9B%B8%E3%81%84%E3%81%A6%E3%81%BF%E3%82%8B">2通りの記入例を比べる <span aria-hidden="true">↓</span></a><a className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-teal-700 bg-white px-3 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-800" href="#%E5%85%88%E3%81%AB%E7%AD%94%E3%81%88%EF%BC%9A%E3%80%8C%E4%B8%89%E8%A6%B3%E7%82%B9%E3%81%A7%E8%A9%95%E4%BE%A1%E3%81%99%E3%82%8B%E3%80%8D%E3%81%A8%E3%80%8C%E8%A9%95%E4%BE%A1%E6%AC%84%E3%82%92%E4%B8%89%E8%A6%B3%E7%82%B9%E3%81%AB%E5%88%86%E3%81%91%E3%82%8B%E3%80%8D%E3%81%AF%E5%88%A5%E3%81%AE%E5%95%8F%E3%81%84">評価欄を三つに分ける必要があるか <span aria-hidden="true">↓</span></a></div>
          <figure className="mt-3 rounded-lg bg-white p-3"><figcaption className="text-sm font-semibold text-gray-900">評価文を、見取った事実で書く <small className="ml-2 text-gray-600">架空例｜小学部・国語</small></figcaption>
          <div className="mt-2 space-y-2 text-sm text-gray-900"><div className="rounded-md border border-gray-200 p-2"><strong>書き換え前</strong><p>意欲的に取り組んだ。</p></div><div className="rounded-md border border-gray-200 p-2"><strong>書き換え後</strong><p>すぐに選べないとき、絵本のページを見返してから、絵カードを一枚指さした。</p></div></div>
          <p className="mt-2 text-sm leading-relaxed text-gray-700">一場面を具体的に書く例です。この一文だけで三観点すべてを判定するものではありません。</p></figure></section>
        )}
        <p className="text-gray-600 text-lg mb-4 leading-relaxed">{article.description}</p>
        <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
          <time>公開: {article.publishedAt}</time>
          <time>内容更新: {article.updatedAt ?? article.publishedAt}</time>
        </div>
        <div className="flex flex-wrap gap-1 mt-3">
          {article.tags.map((tag) => (
            <span key={tag} className="text-xs text-gray-600 bg-gray-100 px-2 py-0.5 rounded">
              #{tag}
            </span>
          ))}
        </div>
      </header>

      {/* 長い記事の目次。見出し id は本文と /resources で共有する headingId() 由来 */}
      <ArticleToc entries={extractToc(article.contentHtml)} />

      {article.slug === 'ai-teaching-tool-handover-note' ? (
        <div style={{ overflowWrap: 'anywhere' }}>
          <ArticleBody contentHtml={article.contentHtml} />
        </div>
      ) : (
        <ArticleBody contentHtml={article.contentHtml} />
      )}
      <ArticleReferences slug={article.slug} />
      <ArticleExperienceNote slug={article.slug} />

      {/* 編集方針・確認プロセス。
          著者位置には運営者の責任表明を先に置き、編集キャラクターはその後に回す。 */}
      <div className="mt-10">
        <EditorialPolicy />
      </div>

      {/* 案内役（編集キャラクター。著者ではない旨はカード内で開示している） */}
      <div className="mt-4">
        <ChifuyuProfileCard variant="compact" />
      </div>

      <ArticleJourneyNav slug={article.slug} />

      {relatedArticles.length > 0 && (
        <aside className="mt-12 pt-8 border-t border-gray-200" aria-labelledby="related-articles">
          <h2 id="related-articles" className="text-lg font-bold text-gray-900 mb-4">関連記事</h2>
          <ul className="space-y-3">
            {relatedArticles.map((r) => (
              <li key={r.slug}>
                <Link
                  href={`/articles/${r.slug}`}
                  className="group flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 hover:text-blue-600 transition-colors"
                >
                  <span className="text-sm font-medium text-gray-800 group-hover:text-blue-600 leading-snug">
                    {r.title}
                  </span>
                  <span className="text-xs text-gray-600 shrink-0">{r.publishedAt}</span>
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      )}

      <div className="mt-8 pt-6 border-t border-gray-200">
        <Link href="/articles" className="text-blue-600 hover:text-blue-800 font-medium">
          ← 記事一覧に戻る
        </Link>
      </div>
      </div>
    </>
  );
}
