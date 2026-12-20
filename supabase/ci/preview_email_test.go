package preview

import (
	"html"
	"html/template"
	"net/url"
	"os"
	"strings"
	"testing"
)

func TestPreviewEmails(t *testing.T) {
	const site = "https://luminar-platform-app-git-integration-shopee-wo-bca88a-conexa-ia.vercel.app"
	for _, flow := range []struct{ name, next, kind string }{
		{"confirmation", "%2Fonboarding&legal_acceptance=test.value", "signup"},
		{"recovery", "%2Fupdate-password", "recovery"},
	} {
		body, err := os.ReadFile("../../docs/legal/preview/auth-" + flow.name + ".html")
		if err != nil {
			t.Fatal(err)
		}
		mail := template.Must(template.New(flow.name).Parse(string(body)))
		callback := "/auth/callback?next=" + flow.next
		for _, tc := range []struct{ name, redirect string }{
			{"preview", site + callback},
			{"legacy", "https://conexa-ia-web-conexa-ia.vercel.app" + callback},
			{"empty", ""},
			{"different-host", site + ".invalid" + callback},
			{"different-route", site + "/auth/callback?next=%2Fother"},
		} {
			t.Run(flow.name+"/"+tc.name, func(t *testing.T) {
				confirmation := "https://test.invalid/verify?token=test&type=" + flow.kind + "&redirect_to=" + url.QueryEscape(tc.redirect)
				var out strings.Builder
				err := mail.Execute(&out, map[string]string{
					"ConfirmationURL": confirmation,
					"TokenHash":       "synthetic_hash",
					"RedirectTo":      tc.redirect,
					"SiteURL":         "http://localhost:3000",
				})
				if err != nil {
					t.Fatal(err)
				}
				_, rest, found := strings.Cut(out.String(), "href=\"")
				raw, tail, closed := strings.Cut(rest, "\"")
				if !found || !closed || strings.Contains(tail, "href=\"") {
					t.Fatal("expected a single link")
				}
				link := html.UnescapeString(raw)
				if tc.name != "preview" {
					if link != confirmation {
						t.Fatal("shared project's default link changed")
					}
					return
				}
				u, err := url.Parse(link)
				if err != nil || !strings.HasPrefix(link, site+"/auth/email-link?") {
					t.Fatal("wrong interstitial")
				}
				q := u.Query()
				if flow.kind == "signup" {
					if len(q) != 1 || q.Get("confirmation_url") != confirmation {
						t.Fatal("nested confirmation URL did not survive rendering")
					}
				} else if len(q) != 2 || q.Get("type") != "recovery" || q.Get("token_hash") != "synthetic_hash" {
					t.Fatal("wrong recovery payload")
				}
			})
		}
	}
}
