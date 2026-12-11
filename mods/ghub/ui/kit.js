// The small drawn pieces the list and the detail share.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";

const ICONS = "mods/ghub/icons";
const SPINNER = "mods/workspace-chrome/spinner.svg";

export const icon = (name) => svg(`${ICONS}/${name}.svg`);
export const spinner = (t) => svg(SPINNER).size(13).flex_none().text_color(t.working).spin(900);

export const iconButton = (t, id, name, action) => div().id(id).size(26).flex_none().flex().items_center().justify_center()
  .rounded(6).text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground))
  .on_click(action).child(icon(name).size(14));

// A GitHub label in its own color: a tint behind, the theme's text on top.
export const chip = (t, { name, color }) => div().flex_none().px(6).py(1).rounded(9).text_size(11)
  .bg(`${color}30`).border(1).border_color(`${color}90`).text_color(t.foreground).child(name);

export const badge = (t, { word, color }) => div().flex_none().px(8).py(2).rounded(10).text_size(11.5).font_medium()
  .bg(t.raised).border(1).border_color(t[color]).text_color(t[color]).child(word);

// The whole body given over to one message: an error, an empty list.
export function notice(t, { title, hint = "", detail = "" }) {
  return v_flex().flex_1().min_h(0).items_center().justify_center().gap(6).px(24)
    .child(div().font_medium().text_color(t.muted).child(title))
    .when(Boolean(hint), (el) => el.child(div().text_size(12).text_color(t.dim).child(hint)))
    .when(Boolean(detail), (el) => el.child(div().text_size(11.5).text_color(t.dim).child(detail)));
}

export const waiting = (t, what) => h_flex().flex_1().min_h(0).items_center().justify_center().gap(8)
  .text_size(12).text_color(t.dim).child(spinner(t)).child(what);

// The 42 px bar every state of the panel keeps: what this is on the left
// (the repo, or the way back from an item), the two actions on the right.
export function header({ t, title, back, busy, onBack, onBrowse, onRefresh }) {
  const lead = back
    ? h_flex().id("ghub-back").h(26).pl(4).pr(8).gap(2).flex_none().items_center().rounded(6).text_size(12).text_color(t.muted)
      .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(onBack)
      .child(icon("back").size(14)).child(back)
    : svg("mods/ghub/icon.svg").size(15).flex_none().text_color(t.muted);
  return h_flex().h(42).flex_none().pl(back ? 8 : 14).pr(8).gap(8).items_center().border_b(1).border_color(t.border)
    .child(lead)
    .child(div().flex_1().min_w(0).truncate().font_semibold().child(title))
    .when(busy, (el) => el.child(spinner(t)))
    .when(Boolean(onBrowse), (el) => el.child(iconButton(t, "ghub-browse", "external", onBrowse)))
    .child(iconButton(t, "ghub-refresh", "refresh", onRefresh));
}
