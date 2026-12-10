<!DOCTYPE html>
<html lang="id">

<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title inertia>O'BIKE | Rental Sepeda</title>

    <!-- Google Fonts (Castoro & Plus Jakarta Sans) & Material Symbols -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    @if (config('services.supabase.url'))
        <link rel="preconnect" href="{{ rtrim(config('services.supabase.url'), '/') }}" crossorigin>
        <link rel="dns-prefetch" href="{{ rtrim(config('services.supabase.url'), '/') }}">
    @endif
    <link
        href="https://fonts.googleapis.com/css2?family=Castoro:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        rel="stylesheet">
    <link
        href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block"
        rel="stylesheet">

    <!-- Tailwind CDN + Konfigurasi Design System -->
    <script src="https://cdn.tailwindcss.com?plugins=forms,container-queries"></script>
    <script>
        tailwind.config = {
            theme: {
                extend: {
                    colors: {
                        'primary': '#54634C',
                        'on-primary': '#FFFFFF',
                        'sage': '#7C8C73',
                        'sage-hover': '#65745D',
                        'sage-deep': '#54634C',
                        'on-sage-deep': '#FFFFFF',
                        'inverse': '#FFFFFF',
                        'surface': '#FAF8F5',
                        'on-surface': '#1C1C1B',
                        'on-surface-muted': '#6E6C65',
                        'surface-container': '#EFE6D8',
                        'on-surface-container': '#1C1C1B',
                        'on-surface-container-muted': '#57554F',
                        'surface-divider': '#E8DFD1',
                        'on-surface-divider': '#1C1C1B',
                        'surface-card': '#FFFFFF',
                        'on-surface-card': '#1C1C1B',
                        'outline': '#E2DBD0',
                        'status-available-bg': '#E5F6D9',
                        'status-available-text': '#3C4B36',
                        'status-pending-bg': '#FEF3C7',
                        'status-pending-text': '#92400E',
                        'status-occupied-bg': '#FEE2E2',
                        'status-occupied-text': '#991B1B',
                    },
                    borderRadius: {
                        'sm': '4px',
                        'DEFAULT': '8px',
                        'lg': '8px',
                        'xl': '16px',
                        'full': '9999px',
                    },
                    spacing: {
                        'gutter-xs': '4px',
                        'gutter-sm': '8px',
                        'gutter-md': '16px',
                        'gutter-lg': '24px',
                        'gutter-xl': '32px',
                        'section': '56px',
                        'page-margin': '24px',
                    },
                    fontFamily: {
                        'serif-editorial': ['"Castoro"', 'serif'],
                        'display': ['"Castoro"', 'serif'],
                        'headline': ['"Plus Jakarta Sans"', 'sans-serif'],
                        'title': ['"Plus Jakarta Sans"', 'sans-serif'],
                        'body': ['"Plus Jakarta Sans"', 'sans-serif'],
                        'label': ['"Plus Jakarta Sans"', 'sans-serif'],
                        'price': ['"Plus Jakarta Sans"', 'sans-serif'],
                    },
                    fontSize: {
                        'display-lg': ['44px', {
                            lineHeight: '50px',
                            letterSpacing: '-0.02em',
                            fontWeight: '600'
                        }],
                        'display-lg-mobile': ['32px', {
                            lineHeight: '38px',
                            letterSpacing: '-0.015em',
                            fontWeight: '600'
                        }],
                        'headline-lg': ['30px', {
                            lineHeight: '36px',
                            letterSpacing: '-0.02em',
                            fontWeight: '600'
                        }],
                        'headline-md': ['22px', {
                            lineHeight: '28px',
                            letterSpacing: '-0.015em',
                            fontWeight: '600'
                        }],
                        'title-md': ['16px', {
                            lineHeight: '24px',
                            letterSpacing: '-0.01em',
                            fontWeight: '600'
                        }],
                        'body-lg': ['16px', {
                            lineHeight: '24px',
                            letterSpacing: '0px',
                            fontWeight: '400'
                        }],
                        'body-md': ['14px', {
                            lineHeight: '22px',
                            letterSpacing: '0px',
                            fontWeight: '400'
                        }],
                        'body-sm': ['13px', {
                            lineHeight: '20px',
                            letterSpacing: '0px',
                            fontWeight: '400'
                        }],
                        'label-lg': ['14px', {
                            lineHeight: '20px',
                            letterSpacing: '0.01em',
                            fontWeight: '600'
                        }],
                        'label-md': ['13px', {
                            lineHeight: '18px',
                            letterSpacing: '0em',
                            fontWeight: '500'
                        }],
                        'price-md': ['15px', {
                            lineHeight: '22px',
                            letterSpacing: '0px',
                            fontWeight: '700'
                        }],
                    },
                    transitionDuration: {
                        'state-change': '150ms',
                        'surface-enter': '250ms',
                    },
                    transitionTimingFunction: {
                        'state-change': 'ease-out',
                        'surface-enter': 'cubic-bezier(0.2, 0, 0, 1)',
                    },
                },
            },
        };
    </script>
    <style>
        .material-symbols-outlined {
            display: inline-block;
            width: 1em;
            height: 1em;
            line-height: 1 !important;
            box-sizing: content-box;
            overflow: hidden;
            white-space: nowrap;
            direction: ltr;
            vertical-align: middle;
        }
    </style>


    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.jsx'])
    @inertiaHead
</head>

<body class="bg-surface text-on-surface font-body antialiased">
    @inertia
    <script src="//instant.page/5.2.0" type="module"></script>
</body>

</html>
