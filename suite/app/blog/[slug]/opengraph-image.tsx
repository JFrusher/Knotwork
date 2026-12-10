import { notFound } from "next/navigation";
import { postBySlug } from "@/lib/blog/posts";
import { postCard } from "@/lib/seo/shareCard";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The link preview for one post: its own title, where every post used to share the front page's card. */
export default async function PostImage({ params }: { params: Promise<{ slug: string }> }) {
  const post = postBySlug((await params).slug);
  if (!post) notFound();
  return postCard(post, size);
}
