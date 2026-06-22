/**
 * elab TV - Premium IPTV Player Logic
 */

document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const playlistPreset = document.getElementById('playlist-preset');
    const customUrlGroup = document.getElementById('custom-url-group');
    const customPlaylistUrl = document.getElementById('custom-playlist-url');
    const loadCustomUrlBtn = document.getElementById('load-custom-url-btn');
    const fileUploadGroup = document.getElementById('file-upload-group');
    const m3uFileInput = document.getElementById('m3u-file-input');
    const fileNameLabel = document.getElementById('file-name-label');
    const mobileMenuTrigger = document.getElementById('mobile-menu-trigger');
    const appSidebar = document.getElementById('app-sidebar');
    const channelSearch = document.getElementById('channel-search');
    const clearSearchBtn = document.getElementById('clear-search-btn');
    const categoriesList = document.getElementById('categories-list');
    const channelsList = document.getElementById('channels-list');
    const channelCount = document.getElementById('channel-count');
    
    // Player DOM
    const videoContainer = document.getElementById('video-container');
    const videoPlayer = document.getElementById('video-player');
    const videoLoader = document.getElementById('video-loader');
    const videoWelcome = document.getElementById('video-welcome');
    const videoError = document.getElementById('video-error');
    const errorMessage = document.getElementById('error-message');
    const retryStreamBtn = document.getElementById('retry-stream-btn');
    const corsHelpBtn = document.getElementById('cors-help-btn');
    
    // Info Bar DOM
    const channelInfoBar = document.getElementById('channel-info-bar');
    const noStreamPlaceholder = document.getElementById('no-stream-placeholder');
    const infoContent = document.getElementById('info-content');
    const currentLogo = document.getElementById('current-logo');
    const currentTitle = document.getElementById('current-title');
    const toggleFavoriteBtn = document.getElementById('toggle-favorite-btn');
    const currentCategory = document.getElementById('current-category');
    const currentUrlDisplay = document.querySelector('#current-url span');
    const shareStreamBtn = document.getElementById('share-stream-btn');
    const qualitySelectorWrapper = document.getElementById('quality-selector-wrapper');
    const qualitySelect = document.getElementById('quality-select');
    
    // Sports Hub DOM
    const sportsScheduleGrid = document.getElementById('sports-schedule-grid');
    
    // Toast Container
    const toastContainer = document.getElementById('toast-container');

    // App State
    let allChannels = [];
    let filteredChannels = [];
    let categories = new Set();
    let currentCategoryFilter = 'all';
    let searchQuery = '';
    let favorites = JSON.parse(localStorage.getItem('elabtv_favorites')) || [];
    let hlsInstance = null;
    let currentlyPlaying = null;
    let itemsToShow = 100; // Chunk rendering size for infinite scroll
    let currentRenderCount = 100;
    let pendingAutoTune = null;
    
    // Initialize Player
    initApp();

    function initApp() {
        setupEventListeners();
        setupTabs();
        initSportsHub();
        loadFavoritesFromStorage();
        
        // Handle URL parameters for direct stream sharing
        const urlParams = new URLSearchParams(window.location.search);
        const shareStreamUrl = urlParams.get('stream');
        const shareStreamName = urlParams.get('name') || 'Shared Stream';
        const shareStreamCategory = urlParams.get('category') || 'Shared';
        const shareStreamLogo = urlParams.get('logo') || '';
        
        if (shareStreamUrl) {
            // Load and play the shared stream directly
            const sharedChannel = {
                name: decodeURIComponent(shareStreamName),
                url: decodeURIComponent(shareStreamUrl),
                group: decodeURIComponent(shareStreamCategory),
                logo: decodeURIComponent(shareStreamLogo)
            };
            
            // Set up a single channel environment
            allChannels = [sharedChannel];
            renderCategories();
            renderChannels();
            playChannel(sharedChannel);
            showToast('Loaded shared stream link!', 'success');
        } else {
            // Load last used playlist or default
            const lastPlaylist = localStorage.getItem('elabtv_last_playlist') || playlistPreset.value;
            playlistPreset.value = lastPlaylist;
            handlePlaylistPresetChange(lastPlaylist);
        }
    }

    // Set up Event Listeners
    function setupEventListeners() {
        // Preset selector change
        playlistPreset.addEventListener('change', (e) => {
            const val = e.target.value;
            localStorage.setItem('elabtv_last_playlist', val);
            handlePlaylistPresetChange(val);
        });

        // Load custom M3U URL
        loadCustomUrlBtn.addEventListener('click', () => {
            const url = customPlaylistUrl.value.trim();
            if (url) {
                fetchAndParseM3U(url);
                localStorage.setItem('elabtv_custom_url', url);
            } else {
                showToast('Please enter a valid URL', 'warning');
            }
        });

        // Local file upload
        m3uFileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                fileNameLabel.textContent = file.name;
                const reader = new FileReader();
                reader.onload = (event) => {
                    const content = event.target.result;
                    parseM3UContent(content);
                    showToast('Playlist loaded from file', 'success');
                };
                reader.readAsText(file);
            }
        });

        // Mobile sidebar toggler
        mobileMenuTrigger.addEventListener('click', (e) => {
            e.stopPropagation();
            appSidebar.classList.toggle('open');
        });

        // Close mobile sidebar on player interaction
        videoContainer.addEventListener('click', () => {
            if (appSidebar.classList.contains('open')) {
                appSidebar.classList.remove('open');
            }
        });

        // Search functionality
        channelSearch.addEventListener('input', (e) => {
            searchQuery = e.target.value.toLowerCase().trim();
            if (searchQuery) {
                clearSearchBtn.classList.remove('hidden');
            } else {
                clearSearchBtn.classList.add('hidden');
            }
            filterAndRenderChannels();
        });

        clearSearchBtn.addEventListener('click', () => {
            channelSearch.value = '';
            searchQuery = '';
            clearSearchBtn.classList.add('hidden');
            filterAndRenderChannels();
        });

        // Category selection
        categoriesList.addEventListener('click', (e) => {
            const btn = e.target.closest('.category-btn');
            if (btn) {
                document.querySelectorAll('.category-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentCategoryFilter = btn.dataset.category;
                filterAndRenderChannels();
                
                // Close sidebar on mobile
                if (window.innerWidth <= 992) {
                    appSidebar.classList.remove('open');
                }
            }
        });

        // Favorites button toggling on player info bar
        toggleFavoriteBtn.addEventListener('click', () => {
            if (currentlyPlaying) {
                toggleFavorite(currentlyPlaying);
            }
        });

        // Share button on player info bar
        shareStreamBtn.addEventListener('click', () => {
            if (currentlyPlaying) {
                const baseUrl = window.location.origin + window.location.pathname;
                const shareUrl = `${baseUrl}?stream=${encodeURIComponent(currentlyPlaying.url)}&name=${encodeURIComponent(currentlyPlaying.name)}&category=${encodeURIComponent(currentlyPlaying.group)}&logo=${encodeURIComponent(currentlyPlaying.logo)}`;
                
                navigator.clipboard.writeText(shareUrl).then(() => {
                    showToast('Share link copied to clipboard!', 'success');
                }).catch(() => {
                    showToast('Failed to copy share link', 'error');
                });
            }
        });

        // Quality selector change listener
        qualitySelect.addEventListener('change', (e) => {
            if (hlsInstance) {
                hlsInstance.currentLevel = parseInt(e.target.value);
                showToast(`Switched quality to: ${qualitySelect.options[qualitySelect.selectedIndex].text}`, 'info');
            }
        });

        // Player Event Handlers
        videoPlayer.addEventListener('waiting', () => {
            videoLoader.classList.remove('hidden');
        });

        videoPlayer.addEventListener('playing', () => {
            videoLoader.classList.add('hidden');
            videoError.classList.add('hidden');
        });

        videoPlayer.addEventListener('error', (e) => {
            handlePlaybackError();
        });

        // Retry Stream Action
        retryStreamBtn.addEventListener('click', () => {
            if (currentlyPlaying) {
                playChannel(currentlyPlaying);
            }
        });

        // CORS Instructions Tab Trigger
        corsHelpBtn.addEventListener('click', () => {
            switchTab('cors-guide');
            const tabsContainer = document.querySelector('.player-tabs-container');
            if (tabsContainer) {
                tabsContainer.scrollIntoView({ behavior: 'smooth' });
            }
        });

        // Keyboard Shortcuts
        document.addEventListener('keydown', (e) => {
            // Only trigger if user is not typing in the search box or URL inputs
            if (document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'SELECT') {
                if (e.code === 'Space') {
                    e.preventDefault();
                    if (videoPlayer.paused) {
                        videoPlayer.play().catch(() => {});
                    } else {
                        videoPlayer.pause();
                    }
                }
            }
        });

        // Fullscreen on double click
        videoContainer.addEventListener('dblclick', () => {
            toggleFullscreen();
        });

        // Infinite scroll for channel list
        channelsList.addEventListener('scroll', () => {
            if (channelsList.scrollTop + channelsList.clientHeight >= channelsList.scrollHeight - 50) {
                if (currentRenderCount < filteredChannels.length) {
                    appendMoreChannels();
                }
            }
        });
    }

    // Handles selecting a playlist dropdown item
    function handlePlaylistPresetChange(presetValue) {
        customUrlGroup.classList.add('hidden');
        fileUploadGroup.classList.add('hidden');

        if (presetValue === 'custom') {
            customUrlGroup.classList.remove('hidden');
            const savedUrl = localStorage.getItem('elabtv_custom_url') || '';
            customPlaylistUrl.value = savedUrl;
            if (savedUrl) fetchAndParseM3U(savedUrl);
        } else if (presetValue === 'upload') {
            fileUploadGroup.classList.remove('hidden');
            fileNameLabel.textContent = 'Choose M3U playlist file...';
        } else {
            fetchAndParseM3U(presetValue);
        }
    }

    // Fetch M3U playlist from URL
    function fetchAndParseM3U(url) {
        // Show skeleton loader
        channelsList.innerHTML = `
            <div class="skeleton-list">
                <div class="skeleton-item"></div>
                <div class="skeleton-item"></div>
                <div class="skeleton-item"></div>
                <div class="skeleton-item"></div>
                <div class="skeleton-item"></div>
            </div>
        `;
        
        fetch(url)
            .then(res => {
                if (!res.ok) throw new Error('Network response error');
                return res.text();
            })
            .then(content => {
                parseM3UContent(content);
                showToast('Playlist loaded successfully!', 'success');
            })
            .catch(err => {
                console.error(err);
                channelsList.innerHTML = `<p style="padding: 20px; color: var(--text-muted); text-align: center;">Error loading playlist. Check your internet connection or verify the URL.</p>`;
                showToast('Failed to load playlist. Streaming host might block browser access (CORS).', 'error');
            });
    }

    // M3U Playlist Parser Logic
    function parseM3UContent(content) {
        const lines = content.split(/\r?\n/);
        allChannels = [];
        categories.clear();
        
        let currentItem = null;

        for (let i = 0; i < lines.length; i++) {
            let line = lines[i].trim();
            if (!line) continue;

            if (line.startsWith('#EXTINF:')) {
                currentItem = {};
                const info = line.substring(8);
                
                // Regex matches
                const logoMatch = info.match(/tvg-logo="([^"]*)"/i);
                const groupMatch = info.match(/group-title="([^"]*)"/i);
                const idMatch = info.match(/tvg-id="([^"]*)"/i);
                const nameAttrMatch = info.match(/tvg-name="([^"]*)"/i);
                
                // Extract Channel Name (after last comma)
                const commaIndex = info.lastIndexOf(',');
                let name = '';
                if (commaIndex !== -1) {
                    name = info.substring(commaIndex + 1).trim();
                } else {
                    name = nameAttrMatch ? nameAttrMatch[1] : 'Unknown Channel';
                }

                currentItem.logo = logoMatch ? logoMatch[1] : '';
                currentItem.group = groupMatch ? groupMatch[1] : 'Uncategorized';
                currentItem.id = idMatch ? idMatch[1] : '';
                currentItem.name = name;
                
                // Add group to categories set
                if (currentItem.group) {
                    categories.add(currentItem.group);
                }
            } else if (line.startsWith('#')) {
                // Skip meta directives
                continue;
            } else if (currentItem) {
                // This line contains the stream URL
                currentItem.url = line;
                allChannels.push(currentItem);
                currentItem = null;
            }
        }

        renderCategories();
        filterAndRenderChannels();
        
        // Handle pending auto-tune
        if (pendingAutoTune) {
            const targetId = pendingAutoTune.channelId;
            const targetName = pendingAutoTune.channelName;
            
            const channel = allChannels.find(c => 
                (c.id && c.id === targetId) || 
                (c.name && c.name.toLowerCase().includes(targetName.toLowerCase()))
            );
            
            if (channel) {
                setTimeout(() => {
                    playChannel(channel);
                    showToast(`Auto-tuned to ${channel.name}!`, 'success');
                    switchTab('now-playing');
                    
                    // Highlight card
                    const channelCards = document.querySelectorAll('.channel-card');
                    channelCards.forEach(card => {
                        const titleEl = card.querySelector('.channel-title');
                        if (titleEl && titleEl.textContent === channel.name) {
                            card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                            card.classList.add('active');
                        } else {
                            card.classList.remove('active');
                        }
                    });
                }, 500);
            } else {
                showToast(`Could not find channel ${targetName} in Sports Preset`, 'warning');
            }
            
            pendingAutoTune = null;
        }
    }

    // Render category sidebar buttons
    function renderCategories() {
        // Reset category container and add standard categories
        categoriesList.innerHTML = `
            <button class="category-btn ${currentCategoryFilter === 'all' ? 'active' : ''}" data-category="all">
                <i class="ri-grid-fill"></i> All Channels
            </button>
            <button class="category-btn ${currentCategoryFilter === 'favorites' ? 'active' : ''}" data-category="favorites">
                <i class="ri-star-fill"></i> Favorites
            </button>
        `;

        // Sort categories alphabetically
        const sortedCategories = Array.from(categories).sort();

        sortedCategories.forEach(cat => {
            if (!cat) return;
            const btn = document.createElement('button');
            btn.className = `category-btn ${currentCategoryFilter === cat ? 'active' : ''}`;
            btn.dataset.category = cat;
            btn.innerHTML = `<i class="ri-folder-line"></i> ${cat}`;
            categoriesList.appendChild(btn);
        });
    }

    // Filter channels list based on Search query & Category filter
    function filterAndRenderChannels() {
        filteredChannels = allChannels.filter(channel => {
            // Category check
            const matchesCategory = 
                currentCategoryFilter === 'all' || 
                (currentCategoryFilter === 'favorites' && isFavorite(channel)) ||
                (channel.group === currentCategoryFilter);
                
            // Search query check
            const matchesSearch = 
                channel.name.toLowerCase().includes(searchQuery) || 
                channel.group.toLowerCase().includes(searchQuery);
                
            return matchesCategory && matchesSearch;
        });

        // Reset pagination variables
        currentRenderCount = itemsToShow;
        channelCount.textContent = filteredChannels.length;
        
        // Render initial batch
        renderChannelsListBatch();
    }

    // Appends more channels on scrolling (Chunk loading for UI speed)
    function renderChannelsListBatch() {
        channelsList.innerHTML = '';
        
        if (filteredChannels.length === 0) {
            channelsList.innerHTML = `<p style="padding: 20px; color: var(--text-muted); text-align: center;">No channels found</p>`;
            return;
        }

        const batch = filteredChannels.slice(0, currentRenderCount);
        batch.forEach(channel => {
            const card = createChannelCard(channel);
            channelsList.appendChild(card);
        });
    }

    function appendMoreChannels() {
        const start = currentRenderCount;
        currentRenderCount = Math.min(currentRenderCount + itemsToShow, filteredChannels.length);
        
        const nextBatch = filteredChannels.slice(start, currentRenderCount);
        nextBatch.forEach(channel => {
            const card = createChannelCard(channel);
            channelsList.appendChild(card);
        });
    }

    // Create a DOM Element for a single Channel card
    function createChannelCard(channel) {
        const card = document.createElement('div');
        const activeClass = currentlyPlaying && currentlyPlaying.url === channel.url ? 'active' : '';
        card.className = `channel-card ${activeClass}`;
        
        const isFav = isFavorite(channel);
        const favIconClass = isFav ? 'ri-star-fill is-fav' : 'ri-star-line';

        // Placeholder logo if missing
        const placeholderLogo = `data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22100%22 height=%22100%22 viewBox=%220 0 100 100%22><rect width=%22100%22 height=%22100%22 fill=%22%23161b26%22/><text x=%2250%25%22 y=%2255%25%22 font-family=%22Outfit%22 font-size=%2232%22 font-weight=%22bold%22 fill=%22%236366f1%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22>${channel.name.slice(0,2).toUpperCase()}</text></svg>`;

        card.innerHTML = `
            <div class="channel-logo-container">
                <img src="${channel.logo || placeholderLogo}" alt="${channel.name}" onerror="this.src='${placeholderLogo}'" loading="lazy">
            </div>
            <div class="channel-meta">
                <div class="channel-title" title="${channel.name}">${channel.name}</div>
                <div class="channel-group-tag" title="${channel.group}">${channel.group}</div>
            </div>
            <div class="channel-card-actions">
                <button class="channel-card-fav-btn ${isFav ? 'is-fav' : ''}" aria-label="Toggle favorite">
                    <i class="${favIconClass}"></i>
                </button>
            </div>
        `;

        // Handle Card Click
        card.addEventListener('click', (e) => {
            // Prevent play stream trigger when clicking the favorite button inside the card
            if (e.target.closest('.channel-card-fav-btn')) {
                e.stopPropagation();
                toggleFavorite(channel);
                return;
            }

            // Remove active style from other cards
            document.querySelectorAll('.channel-card').forEach(c => c.classList.remove('active'));
            card.classList.add('active');

            // Play stream
            playChannel(channel);

            // Close sidebar on mobile
            if (window.innerWidth <= 992) {
                appSidebar.classList.remove('open');
            }
        });

        return card;
    }

    // Stream Playback Logic using HLS.js
    function playChannel(channel) {
        currentlyPlaying = channel;
        
        // UI reset
        videoWelcome.classList.add('hidden');
        videoError.classList.add('hidden');
        videoLoader.classList.remove('hidden');
        qualitySelectorWrapper.classList.add('hidden');
        
        // Show info bar details
        noStreamPlaceholder.classList.add('hidden');
        infoContent.classList.remove('hidden');
        
        // Automatically switch tab to "now-playing"
        switchTab('now-playing');
        
        // Populate info panel
        const placeholderLogo = `data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22100%22 height=%22100%22 viewBox=%220 0 100 100%22><rect width=%22100%22 height=%22100%22 fill=%22%23161b26%22/><text x=%2250%25%22 y=%2255%25%22 font-family=%22Outfit%22 font-size=%2232%22 font-weight=%22bold%22 fill=%22%236366f1%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22>${channel.name.slice(0,2).toUpperCase()}</text></svg>`;
        currentLogo.src = channel.logo || placeholderLogo;
        currentTitle.textContent = channel.name;
        currentCategory.innerHTML = `<i class="ri-folder-open-line"></i> ${channel.group}`;
        currentUrlDisplay.textContent = channel.url;
        currentUrlDisplay.parentElement.title = channel.url;

        // Toggle favorite button state on info bar
        if (isFavorite(channel)) {
            toggleFavoriteBtn.classList.add('active');
            toggleFavoriteBtn.innerHTML = `<i class="ri-star-fill"></i>`;
        } else {
            toggleFavoriteBtn.classList.remove('active');
            toggleFavoriteBtn.innerHTML = `<i class="ri-star-line"></i>`;
        }

        // Reset previous player instances
        if (hlsInstance) {
            hlsInstance.destroy();
            hlsInstance = null;
        }

        // HLS Streaming implementation
        if (channel.url.includes('.m3u8') || channel.url.includes('.m3u') || channel.url.includes('stream')) {
            if (Hls.isSupported()) {
                hlsInstance = new Hls({
                    enableWorker: true,
                    lowLatencyMode: false, // Disabling low latency is crucial to allow pre-buffering
                    maxBufferLength: 90, // Aggressively buffer up to 90 seconds (1.5 mins) when network is fast
                    maxMaxBufferLength: 180, // Buffer up to 180 seconds (3 mins) if manifest allows
                    maxBufferSize: 250 * 1024 * 1024, // Increase memory limit to 250MB for cached video chunks
                    maxBufferHole: 0.5, // Auto-skip minor gaps in stream
                    highBufferWatchdogPeriod: 3, // Watchdog to keep stream moving smoothly
                    abrBandwidthFactor: 0.8,
                    abrBandwidthUpFactor: 0.7,
                    manifestLoadingMaxRetry: 6,
                    manifestLoadingRetryDelay: 1000,
                    levelLoadingMaxRetry: 6,
                    levelLoadingRetryDelay: 1000,
                    fragLoadingMaxRetry: 6,
                    fragLoadingRetryDelay: 1000
                });
                
                hlsInstance.loadSource(channel.url);
                hlsInstance.attachMedia(videoPlayer);
                
                hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
                    videoPlayer.play()
                        .then(() => {
                            videoLoader.classList.add('hidden');
                        })
                        .catch(err => {
                            console.error('Autoplay blocked or stream play failed', err);
                        });

                    // Populate Quality Levels Dropdown
                    const levels = hlsInstance.levels;
                    if (levels && levels.length > 1) {
                        qualitySelect.innerHTML = '<option value="-1">Auto Quality</option>';
                        levels.forEach((level, index) => {
                            const opt = document.createElement('option');
                            opt.value = index;
                            const height = level.height;
                            const bitrate = Math.round(level.bitrate / 1000);
                            const name = level.name || (height ? `${height}p` : `Level ${index + 1}`);
                            opt.textContent = `${name} (${bitrate} kbps)`;
                            qualitySelect.appendChild(opt);
                        });
                        
                        qualitySelect.value = hlsInstance.currentLevel;
                        qualitySelectorWrapper.classList.remove('hidden');
                    } else {
                        qualitySelectorWrapper.classList.add('hidden');
                    }
                });

                hlsInstance.on(Hls.Events.ERROR, (event, data) => {
                    if (data.fatal) {
                        switch (data.type) {
                            case Hls.ErrorTypes.NETWORK_ERROR:
                                console.error('HLS Network error', data);
                                hlsInstance.startLoad();
                                break;
                            case Hls.ErrorTypes.MEDIA_ERROR:
                                console.error('HLS Media error', data);
                                hlsInstance.recoverMediaError();
                                break;
                            default:
                                handlePlaybackError();
                                break;
                        }
                    }
                });
            } 
            // Support native HLS (Safari, iOS Chrome/Firefox)
            else if (videoPlayer.canPlayType('application/vnd.apple.mpegurl')) {
                videoPlayer.src = channel.url;
                videoPlayer.addEventListener('loadedmetadata', () => {
                    videoPlayer.play()
                        .then(() => {
                            videoLoader.classList.add('hidden');
                        })
                        .catch(() => {});
                });
            } else {
                videoLoader.classList.add('hidden');
                errorMessage.textContent = 'HLS streaming playback is not supported by your browser. Please try using modern Chrome, Firefox, or Safari.';
                videoError.classList.remove('hidden');
            }
        } 
        // Fallback for standard video links (MP4, WEBM etc)
        else {
            videoPlayer.src = channel.url;
            videoPlayer.load();
            videoPlayer.play()
                .then(() => {
                    videoLoader.classList.add('hidden');
                })
                .catch(err => {
                    console.error(err);
                    handlePlaybackError();
                });
        }
    }

    // Handles Playback Errors (CORS/Offline streams)
    function handlePlaybackError() {
        videoLoader.classList.add('hidden');
        errorMessage.innerHTML = `
            The stream could not be loaded.<br>
            This occurs if the channel server is offline, if the URL is invalid, or due to browser security restrictions (<strong>CORS</strong>).
        `;
        videoError.classList.remove('hidden');
    }

    // Toggle Favorites List
    function toggleFavorite(channel) {
        const index = favorites.findIndex(f => f.url === channel.url);
        
        if (index === -1) {
            favorites.push(channel);
            showToast(`Added ${channel.name} to Favorites`, 'success');
        } else {
            favorites.splice(index, 1);
            showToast(`Removed ${channel.name} from Favorites`, 'info');
        }

        // Save to local storage
        localStorage.setItem('elabtv_favorites', JSON.stringify(favorites));

        // Re-render UI elements
        renderCategories();
        filterAndRenderChannels();

        // Update active player's info bar favorite button state
        if (currentlyPlaying && currentlyPlaying.url === channel.url) {
            const isFavNow = isFavorite(channel);
            if (isFavNow) {
                toggleFavoriteBtn.classList.add('active');
                toggleFavoriteBtn.innerHTML = `<i class="ri-star-fill"></i>`;
            } else {
                toggleFavoriteBtn.classList.remove('active');
                toggleFavoriteBtn.innerHTML = `<i class="ri-star-line"></i>`;
            }
        }
    }

    function isFavorite(channel) {
        return favorites.some(f => f.url === channel.url);
    }

    function loadFavoritesFromStorage() {
        favorites = JSON.parse(localStorage.getItem('elabtv_favorites')) || [];
    }

    // Toast Alert Notification System
    function showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        
        let iconClass = 'ri-information-line';
        if (type === 'success') iconClass = 'ri-checkbox-circle-line';
        if (type === 'error') iconClass = 'ri-error-warning-line';
        if (type === 'warning') iconClass = 'ri-alert-line';

        toast.innerHTML = `
            <i class="${iconClass}"></i>
            <span>${message}</span>
        `;
        
        toastContainer.appendChild(toast);

        // Slide out after 3.5s
        setTimeout(() => {
            toast.style.animation = 'fadeOut 0.3s forwards';
            setTimeout(() => {
                toast.remove();
            }, 300);
        }, 3500);
    }

    // Fullscreen Toggler
    function toggleFullscreen() {
        if (!document.fullscreenElement) {
            if (videoContainer.requestFullscreen) {
                videoContainer.requestFullscreen();
            } else if (videoContainer.webkitRequestFullscreen) { /* Safari */
                videoContainer.webkitRequestFullscreen();
            } else if (videoContainer.msRequestFullscreen) { /* IE11 */
                videoContainer.msRequestFullscreen();
            }
        } else {
            if (document.exitFullscreen) {
                document.exitFullscreen();
            }
        }
    }

    // NEW: Tabs System setup and handlers
    function setupTabs() {
        const tabButtons = document.querySelectorAll('.tab-btn');
        tabButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                const targetTab = btn.dataset.tab;
                switchTab(targetTab);
            });
        });
    }

    function switchTab(tabId) {
        const tabButtons = document.querySelectorAll('.tab-btn');
        const tabPanels = document.querySelectorAll('.tab-panel');
        
        tabButtons.forEach(btn => {
            if (btn.dataset.tab === tabId) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
        
        tabPanels.forEach(panel => {
            if (panel.id === `tab-${tabId}`) {
                panel.classList.add('active');
            } else {
                panel.classList.remove('active');
            }
        });
    }

    // NEW: Live Sports Hub Dashboard logic
    function initSportsHub() {
        const matches = [
            // Live Matches
            {
                sport: 'Football',
                tournament: 'FIFA World Cup Classic',
                team1: '⚽ Argentina',
                team2: 'France',
                score: '3 - 3',
                status: 'live',
                timeText: 'LIVE - 88\'',
                channelId: 'FIFA.tv',
                channelName: 'FIFA Plus'
            },
            {
                sport: 'Football',
                tournament: 'La Liga Live',
                team1: '⚽ Barcelona',
                team2: 'Real Madrid',
                score: '2 - 1',
                status: 'live',
                timeText: 'LIVE - 42\'',
                channelId: 'BeinSportsXtra.us',
                channelName: 'BeIN Sports XTRA'
            },
            {
                sport: 'Cricket',
                tournament: 'T20 International Live',
                team1: '🏏 Bangladesh',
                team2: 'India',
                score: '154/4 (18.2)',
                status: 'live',
                timeText: 'LIVE - 2nd Innings',
                channelId: 'TSports.bd@SD',
                channelName: 'T Sports'
            },
            {
                sport: 'Extreme Sports',
                tournament: 'Red Bull Cliff Diving',
                team1: '🏍️ Divers Group A',
                team2: 'Round 3',
                score: 'Live Stream',
                status: 'live',
                timeText: 'LIVE NOW',
                channelId: 'RedBullTV.at',
                channelName: 'Red Bull TV'
            },
            // Upcoming Matches (Dynamic relative dates)
            {
                sport: 'Football',
                tournament: 'Copa America Qualifier',
                team1: '⚽ Brazil',
                team2: 'Uruguay',
                score: '',
                status: 'upcoming',
                timeOffsetHours: 2.5,
                channelId: 'TUDNExtra1.us',
                channelName: 'TUDN Extra'
            },
            {
                sport: 'Cricket',
                tournament: 'Test Series',
                team1: '🏏 England',
                team2: 'Australia',
                score: '',
                status: 'upcoming',
                timeOffsetHours: 18,
                channelId: 'TSports.bd@SD',
                channelName: 'T Sports'
            },
            {
                sport: 'Football',
                tournament: 'US College Football',
                team1: '🏈 Oregon State',
                team2: 'Washington',
                score: '',
                status: 'upcoming',
                timeOffsetHours: 28,
                channelId: 'Pac12.us',
                channelName: 'Pac-12 Network'
            },
            {
                sport: 'Combat Sports',
                tournament: 'Impact Wrestling Live Fight',
                team1: '🤼 Championship Belt',
                team2: 'Main Event',
                score: '',
                status: 'upcoming',
                timeOffsetHours: 4,
                channelId: 'ImpactWrestling.us',
                channelName: 'Impact Wrestling'
            }
        ];

        renderSportsHub(matches);
    }

    function renderSportsHub(matches) {
        if (!sportsScheduleGrid) return;
        sportsScheduleGrid.innerHTML = '';
        
        // Group matches by Sport/Category
        const sports = {};
        matches.forEach(match => {
            if (!sports[match.sport]) {
                sports[match.sport] = [];
            }
            sports[match.sport].push(match);
        });

        // Render each category block
        for (const sportName in sports) {
            const block = document.createElement('div');
            block.className = 'sports-category-block';
            
            const title = document.createElement('div');
            title.className = 'sports-category-title';
            title.textContent = sportName;
            block.appendChild(title);
            
            sports[sportName].forEach(match => {
                const card = createMatchCard(match);
                block.appendChild(card);
            });
            
            sportsScheduleGrid.appendChild(block);
        }
    }

    function createMatchCard(match) {
        const card = document.createElement('div');
        card.className = `match-card ${match.status === 'live' ? 'live' : ''}`;
        
        // Compute relative time string for upcoming matches
        let timeDisplay = '';
        if (match.status === 'live') {
            timeDisplay = `
                <span class="match-badge live-tag">
                    <span class="live-pulse"></span> ${match.timeText}
                </span>
            `;
        } else {
            const now = new Date();
            const matchTime = new Date(now.getTime() + match.timeOffsetHours * 60 * 60 * 1000);
            let timeStr = '';
            
            if (match.timeOffsetHours < 12 && matchTime.getDate() === now.getDate()) {
                timeStr = 'Today at ' + matchTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            } else if (matchTime.getDate() === new Date(now.getTime() + 24*60*60*1000).getDate()) {
                timeStr = 'Tomorrow at ' + matchTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            } else {
                timeStr = matchTime.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' at ' + matchTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            }
            
            timeDisplay = `
                <span class="match-badge upcoming-tag">
                    <i class="ri-time-line"></i> ${timeStr}
                </span>
            `;
        }

        const scoreDisplay = match.score ? `<span class="match-score">${match.score}</span>` : '';

        card.innerHTML = `
            <div class="match-card-main">
                <div class="match-badge-row">
                    ${timeDisplay}
                    <span class="match-tournament">${match.tournament}</span>
                </div>
                <div class="match-teams">
                    <span class="match-team">${match.team1}</span>
                    <span class="match-versus">vs</span>
                    <span class="match-team">${match.team2}</span>
                    ${scoreDisplay}
                </div>
                <div class="match-meta-row">
                    <i class="ri-tv-line"></i> Broadcast Channel: ${match.channelName}
                </div>
            </div>
            <div class="match-watch-btn">
                <button class="btn btn-primary watch-now-btn" ${match.status !== 'live' ? 'disabled' : ''}>
                    <i class="ri-play-fill"></i> ${match.status === 'live' ? 'Watch Live' : 'Upcoming'}
                </button>
            </div>
        `;

        // Watch button click listener
        if (match.status === 'live') {
            const watchBtn = card.querySelector('.watch-now-btn');
            watchBtn.addEventListener('click', () => {
                tuneToMatchChannel(match.channelId, match.channelName);
            });
        }

        return card;
    }

    // Auto-tuning Logic to connect matches directly to IPTV channels
    function tuneToMatchChannel(channelId, channelName) {
        // Step 1: Look for the channel in current playlist
        const channel = allChannels.find(c => 
            (c.id && c.id === channelId) || 
            (c.name && c.name.toLowerCase().includes(channelName.toLowerCase()))
        );

        if (channel) {
            // Channel found, play it immediately
            playChannel(channel);
            showToast(`Tuning to ${channel.name}...`, 'success');
            switchTab('now-playing');
            
            // Focus on the channel in the list
            const channelCards = document.querySelectorAll('.channel-card');
            channelCards.forEach(card => {
                const titleEl = card.querySelector('.channel-title');
                if (titleEl && titleEl.textContent === channel.name) {
                    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    card.classList.add('active');
                } else {
                    card.classList.remove('active');
                }
            });
        } else {
            // Step 2: Channel not found in current playlist. Switch to sports_preset.m3u
            showToast(`Switching playlist to elab Sports Preset for ${channelName}...`, 'info');
            pendingAutoTune = { channelId, channelName };
            
            playlistPreset.value = 'sports_preset.m3u';
            localStorage.setItem('elabtv_last_playlist', 'sports_preset.m3u');
            handlePlaylistPresetChange('sports_preset.m3u');
        }
    }
});
