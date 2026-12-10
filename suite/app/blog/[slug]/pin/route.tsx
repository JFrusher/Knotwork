import { notFound } from "next/navigation";
import { POSTS, postBySlug } from "@/lib/blog/posts";
import { PIN, postCard } from "@/lib/seo/shareCard";

export function generateStaticParams() {
  return POSTS.map((post) => ({ slug: post.slug }));
}

/** The tall image for Pinterest: the post's title, as its link preview has it. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const post = postBySlug((await params).slug);
  if (!post) notFound();
  return postCard(post, PIN);
}
