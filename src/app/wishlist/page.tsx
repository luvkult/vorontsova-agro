import { redirect } from "next/navigation";

// Wishlist now lives under /account/wishlist so it inherits the account
// layout (chip rail). Old `/wishlist` URL kept as a permanent redirect for
// existing bookmarks and historical email links.
export default function WishlistRedirect() {
  redirect("/account/wishlist");
}
