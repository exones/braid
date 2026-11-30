#Requires -Version 7.6
# The website in site/ stays self-contained: it works opened from disk and from
# GitHub Pages under /braid/, loads nothing from another host and ships no script
# but its own. The real folder must have no finding, and a copy with one thing
# broken must have one, so a check that stopped looking is seen.

BeforeAll {
  $script:Site = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../site'))

  # Microsoft's Cascadia Code 2407.24, woff2/static/CascadiaCode-Regular.woff2. Its OFL reserves the
  # font's name for unmodified copies, so a subset or a re-compressed file may not ship under it.
  $script:CascadiaSha256 = '55e460d6c9345a4769ed28fc9f01ecc2160a10e95080523f3d340a0d208288c8'

  # The address GitHub Pages serves the site at: the one address the page names as its own.
  $script:Address = 'https://exones.io/braid/'
  # The Discord invite expires and gets replaced, so only the redirect page may name it.
  $script:RedirectPage = 'discord/index.html'
  $script:InvitePattern = '(?:https?://)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com/invite)/[\w-]+'

  function Get-SiteFindings {
    param([Parameter(Mandatory = $true)][string]$Root)

    $files = @(Get-ChildItem -LiteralPath $Root -Recurse -File -Force |
        ForEach-Object { [System.IO.Path]::GetRelativePath($Root, $_.FullName).Replace('\', '/') })
    $findings = [System.Collections.Generic.List[string]]::new()

    # A reference the browser fetches (-Loads) or a link the visitor follows.
    function Test-Reference {
      param([string]$From, [string]$Target, [switch]$Loads, [string[]]$Ids = @())
      if ($Target.StartsWith('data:')) { return }
      if ($Target -match '^([a-z][a-z0-9+.-]*:|//)') {
        if ($Loads) { $findings.Add("${From}: loads from outside the site: $Target") }
        elseif ($Target -notmatch '^(https|mailto):') { $findings.Add("${From}: a link that is neither https nor local: $Target") }
        return
      }
      if ($Target.StartsWith('#')) {
        if ($Ids -cnotcontains $Target.Substring(1)) { $findings.Add("${From}: no element with the id of $Target") }
        return
      }
      if ($Target.StartsWith('/')) {
        $findings.Add("${From}: a path from the host's root breaks from disk and under /braid/: $Target")
        return
      }
      $path = [uri]::UnescapeDataString(($Target -split '[#?]', 2)[0])
      # A link to a folder opens its index.html, as Pages serves it.
      if (-not $Loads -and $path.EndsWith('/')) { $path += 'index.html' }
      $base = Split-Path -Parent (Join-Path $Root $From)
      $relative = [System.IO.Path]::GetRelativePath($Root, [System.IO.Path]::GetFullPath((Join-Path $base $path))).Replace('\', '/')
      # Compared with case, as Pages and Linux do.
      if ($files -cnotcontains $relative) { $findings.Add("${From}: no such file in the site: $Target") }
    }

    function Test-Css {
      param([string]$From, [string]$Css)
      $text = $Css -replace '(?s)/\*.*?\*/', ''
      foreach ($match in [regex]::Matches($text, 'url\(\s*["'']?([^"'')]*)["'']?\s*\)|@import\s+["'']([^"'']*)["'']')) {
        Test-Reference -From $From -Target ($match.Groups[1].Value + $match.Groups[2].Value) -Loads
      }
      if ($text -match 'image-set\(\s*["'']') { $findings.Add("${From}: image-set with a bare string is not checked; use url()") }
    }

    $reducedMotion = $false
    foreach ($file in $files) {
      $full = Join-Path $Root $file
      if ($file -match '\.(html|css|js)$') {
        $invites = @([regex]::Matches((Get-Content -LiteralPath $full -Raw), $script:InvitePattern) | ForEach-Object { $_.Value })
        if ($file -cne $script:RedirectPage) {
          if ($invites) { $findings.Add("${file}: the Discord invite belongs in $($script:RedirectPage) alone; link to discord/") }
        } elseif ($invites.Count -lt 2 -or @($invites | Sort-Object -Unique -CaseSensitive).Count -ne 1) {
          $findings.Add("${file}: the redirect and its link must name one invite")
        }
      }
      switch -Regex ($file) {
        '\.html$' {
          $html = (Get-Content -LiteralPath $full -Raw) -replace '(?s)<!--.*?-->', ''
          $ids = @([regex]::Matches($html, '\sid="([^"]+)"') | ForEach-Object { $_.Groups[1].Value })
          foreach ($block in [regex]::Matches($html, '(?s)<style[^>]*>(.*?)</style>')) { Test-Css -From $file -Css $block.Groups[1].Value }
          foreach ($script in [regex]::Matches($html, '(?s)<script([^>]*)>(.*?)</script>')) {
            if ($script.Groups[1].Value -notmatch '\ssrc="site\.js"' -or $script.Groups[2].Value.Trim()) {
              $findings.Add("${file}: a script other than site.js")
            }
          }
          foreach ($tag in [regex]::Matches($html, '<([a-zA-Z][\w:-]*)((?:\s+[^\s=<>/"'']+(?:\s*=\s*(?:"[^"]*"|''[^'']*''|[^\s>"'']+))?)*)\s*/?>')) {
            $name = $tag.Groups[1].Value.ToLowerInvariant()
            if ($name -in 'base', 'iframe', 'object', 'embed') { $findings.Add("${file}: <$name> is not used on this site") }
            # No autoplay, so reduced motion and a page without script show the poster.
            if ($name -eq 'video') {
              if ($tag.Groups[2].Value -match '\sautoplay\b') { $findings.Add("${file}: a video with autoplay") }
              if ($tag.Groups[2].Value -notmatch '\sposter="') { $findings.Add("${file}: a video without a poster") }
            }
            foreach ($attribute in [regex]::Matches($tag.Groups[2].Value, '\s+([^\s=<>/"'']+)(?:\s*=\s*(?:"([^"]*)"|''([^'']*)''|([^\s>"'']+)))?')) {
              $key = $attribute.Groups[1].Value.ToLowerInvariant()
              $value = $attribute.Groups[2].Value + $attribute.Groups[3].Value + $attribute.Groups[4].Value
              if ($key -like 'on*') { $findings.Add("${file}: an inline $key handler") }
              elseif ($key -eq 'style') { Test-Css -From $file -Css $value }
              elseif ($key -eq 'http-equiv' -and $value -eq 'refresh') {
                # A link out, not a loaded resource: only the Discord page redirects, and only to an invite.
                if ($file -cne $script:RedirectPage -or $tag.Value -cnotmatch 'content="0; url=https://discord\.gg/[\w-]+"') {
                  $findings.Add("${file}: a refresh redirect")
                }
              }
              # The canonical link names the page's address; the browser fetches nothing for it.
              elseif ($key -eq 'href' -and $name -eq 'link' -and $tag.Value -match '\srel="canonical"') {
                if ($value -cne $script:Address) { $findings.Add("${file}: the canonical address is not $($script:Address): $value") }
              }
              elseif ($key -in 'src', 'poster', 'data') { Test-Reference -From $file -Target $value -Loads -Ids $ids }
              elseif ($key -eq 'srcset') {
                foreach ($candidate in ($value -split ',')) { Test-Reference -From $file -Target (($candidate.Trim() -split '\s+')[0]) -Loads }
              }
              elseif ($key -in 'href', 'xlink:href') { Test-Reference -From $file -Target $value -Loads:($name -notin 'a', 'area') -Ids $ids }
            }
          }
        }
        '\.css$' {
          $css = Get-Content -LiteralPath $full -Raw
          Test-Css -From $file -Css $css
          if (($css -replace '(?s)/\*.*?\*/', '') -match '@media[^{]*\(prefers-reduced-motion:') { $reducedMotion = $true }
        }
        '\.(js|mjs)$' {
          if ($file -cne 'site.js') { $findings.Add("${file}: the site's only script is site.js") }
          $js = Get-Content -LiteralPath $full -Raw
          if ($js -match 'https?:|\bfetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\bimport\b|createElement\(|innerHTML') {
            $findings.Add("${file}: a way to load or send something: $($Matches[0])")
          }
        }
        '\.svg$' {
          $findings.Add("${file}: an SVG file can load and run things of its own; draw it inline in the page")
        }
        '^fonts/[^/]+\.(woff2?|ttf|otf)$' {
          $licence = if ($file -like 'fonts/poppins-*') { 'fonts/poppins-OFL.txt' }
          elseif ($file -ceq 'fonts/CascadiaCode-Regular.woff2') { 'fonts/cascadia-code-OFL.txt' }
          if (-not $licence -or $files -cnotcontains $licence -or
            (Get-Content -LiteralPath (Join-Path $Root $licence) -Raw) -notmatch 'SIL OPEN FONT LICENSE Version 1\.1') {
            $findings.Add("${file}: no SIL OFL 1.1 text next to it")
          }
          if ($file -ceq 'fonts/CascadiaCode-Regular.woff2' -and (Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash -ne $script:CascadiaSha256) {
            $findings.Add("${file}: not the upstream file, and its licence reserves the name")
          }
        }
      }
    }
    if (-not $reducedMotion) { $findings.Add('no prefers-reduced-motion rule in the CSS') }
    if ($files -ccontains 'index.html') {
      $index = Get-Content -LiteralPath (Join-Path $Root 'index.html') -Raw
      foreach ($tag in "<link rel=`"canonical`" href=`"$($script:Address)`">", "<meta property=`"og:url`" content=`"$($script:Address)`">") {
        if (-not $index.Contains($tag)) { $findings.Add("index.html: missing $tag") }
      }
    }
    foreach ($required in 'index.html', '.nojekyll', $script:RedirectPage) {
      if ($files -cnotcontains $required) { $findings.Add("missing $required") }
    }
    # The weight budget of the whole site, uncompressed (0089/A, skeleton.md).
    $bytes = (Get-ChildItem -LiteralPath $Root -Recurse -File -Force | Measure-Object -Property Length -Sum).Sum
    if ($bytes -gt 850KB) { $findings.Add("the site weighs $bytes bytes, over 850 KB") }
    return @($findings)
  }

  function Copy-Site {
    $copy = Join-Path $TestDrive ([System.IO.Path]::GetRandomFileName())
    Copy-Item -LiteralPath $script:Site -Destination $copy -Recurse -Force
    return $copy
  }
}

Describe 'site/' {
  It 'is self-contained' {
    Get-SiteFindings -Root $script:Site | Should -BeNullOrEmpty
  }

  It 'finds <name>' -ForEach @(
    @{ name = 'a script from another host'; file = 'index.html'; from = '</body>'; to = '<script src="https://cdn.example/x.js"></script></body>'; finding = '*loads from outside*' }
    @{ name = 'an inline script'; file = 'index.html'; from = '</body>'; to = '<script>alert(1)</script></body>'; finding = '*other than site.js*' }
    @{ name = 'a stylesheet from another host'; file = 'index.html'; from = 'href="style.css"'; to = 'href="//fonts.example/css"'; finding = '*loads from outside*' }
    @{ name = 'a picture from another host'; file = 'index.html'; from = 'src="img/plan.webp"'; to = 'src="https://img.example/plan.webp"'; finding = '*loads from outside*' }
    @{ name = 'a font from another host'; file = 'style.css'; from = 'url("fonts/poppins-latin-400.woff2")'; to = 'url("https://fonts.example/p.woff2")'; finding = '*loads from outside*' }
    @{ name = 'a missing picture'; file = 'index.html'; from = 'src="img/plan.webp"'; to = 'src="img/gone.webp"'; finding = '*no such file*' }
    @{ name = 'a name in the wrong case'; file = 'index.html'; from = 'src="img/plan.webp"'; to = 'src="img/Plan.webp"'; finding = '*no such file*' }
    @{ name = 'a file outside the site'; file = 'index.html'; from = 'href="style.css"'; to = 'href="../LICENSE"'; finding = '*no such file*' }
    @{ name = 'a jump to nowhere'; file = 'index.html'; from = 'href="#day"'; to = 'href="#night"'; finding = '*no element with the id*' }
    @{ name = 'a path from the root'; file = 'index.html'; from = 'src="site.js"'; to = 'src="/site.js"'; finding = "*from the host's root*" }
    @{ name = 'a request from the script'; file = 'site.js'; from = "const KEY = 'braid-theme';"; to = "const KEY = 'braid-theme'; fetch('x');"; finding = '*load or send*' }
    @{ name = 'another canonical address'; file = 'index.html'; from = 'rel="canonical" href="https://exones.io/braid/"'; to = 'rel="canonical" href="https://exones.github.io/braid/"'; finding = '*canonical address is not*' }
    @{ name = 'no og:url'; file = 'index.html'; from = 'property="og:url"'; to = 'property="og:other"'; finding = '*missing <meta property="og:url"*' }
    @{ name = 'a video with autoplay'; file = 'index.html'; from = ' muted loop'; to = ' autoplay muted loop'; finding = '*video with autoplay*' }
    @{ name = 'a video without a poster'; file = 'index.html'; from = 'poster="img/demo-poster.webp"'; to = ''; finding = '*without a poster*' }
    @{ name = 'a missing recording'; file = 'index.html'; from = 'src="img/demo.mp4"'; to = 'src="img/gone.mp4"'; finding = '*no such file*' }
    @{ name = 'the invite on the page'; file = 'index.html'; from = 'href="discord/"'; to = 'href="https://discord.gg/mdW8j33jv"'; finding = '*belongs in discord/index.html alone*' }
    @{ name = 'two different invites'; file = 'discord/index.html'; from = 'href="https://discord.gg/mdW8j33jv"'; to = 'href="https://discord.gg/other"'; finding = '*must name one invite*' }
    @{ name = 'a redirect elsewhere'; file = 'discord/index.html'; from = 'url=https://discord.gg/mdW8j33jv'; to = 'url=https://example.com/'; finding = '*a refresh redirect*' }
    @{ name = 'a redirect on the page'; file = 'index.html'; from = '<meta charset="utf-8">'; to = '<meta charset="utf-8"><meta http-equiv="refresh" content="0; url=https://discord.gg/x">'; finding = '*a refresh redirect*' }
    @{ name = 'a link to a folder with no page'; file = 'index.html'; from = 'href="discord/"'; to = 'href="chat/"'; finding = '*no such file*' }
    @{ name = 'no reduced-motion rule'; file = 'style.css'; from = '(prefers-reduced-motion: no-preference)'; to = '(min-width: 1px)'; finding = '*no prefers-reduced-motion rule*' }
  ) {
    $copy = Copy-Site
    $path = Join-Path $copy $file
    $text = Get-Content -LiteralPath $path -Raw
    $text.Contains($from) | Should -BeTrue
    Set-Content -LiteralPath $path -Value $text.Replace($from, $to) -NoNewline
    (Get-SiteFindings -Root $copy) -like $finding | Should -Not -BeNullOrEmpty
  }

  It 'finds a second script file' {
    $copy = Copy-Site
    Set-Content -LiteralPath (Join-Path $copy 'gsap.min.js') -Value '0'
    (Get-SiteFindings -Root $copy) -like '*only script*' | Should -Not -BeNullOrEmpty
  }

  It 'finds a missing licence and a changed Cascadia file' {
    $copy = Copy-Site
    Remove-Item -LiteralPath (Join-Path $copy 'fonts/poppins-OFL.txt')
    Add-Content -LiteralPath (Join-Path $copy 'fonts/CascadiaCode-Regular.woff2') -Value 'x'
    $findings = Get-SiteFindings -Root $copy
    $findings -like 'fonts/poppins-*no SIL OFL*' | Should -Not -BeNullOrEmpty
    $findings -like '*not the upstream file*' | Should -Not -BeNullOrEmpty
  }
}
