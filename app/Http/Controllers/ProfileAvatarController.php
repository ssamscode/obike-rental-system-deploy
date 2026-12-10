<?php

namespace App\Http\Controllers;

use App\Services\SupabaseStorageService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class ProfileAvatarController extends Controller
{
    public function __construct(
        private readonly SupabaseStorageService $supabaseStorage
    ) {}

    public function update(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'avatar' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ], [
            'avatar.required' => 'Silakan pilih file foto profil terlebih dahulu.',
            'avatar.image' => 'File yang diunggah harus berupa gambar.',
            'avatar.mimes' => 'Format foto profil harus JPG, JPEG, PNG, atau WEBP.',
            'avatar.max' => 'Ukuran foto profil maksimal 2 MB.',
        ]);

        $user = $request->user();
        $oldAvatar = $user->avatar_path;

        $uploaded = $this->supabaseStorage->upload($validated['avatar'], 'avatars');

        $user->update([
            'avatar_path' => $uploaded['url'],
        ]);

        if ($oldAvatar) {
            $this->supabaseStorage->delete($oldAvatar);
        }

        return back()->with('success', 'Foto profil berhasil diperbarui.');
    }

    public function destroy(Request $request): RedirectResponse
    {
        $user = $request->user();
        $oldAvatar = $user->avatar_path;

        $user->update([
            'avatar_path' => null,
        ]);

        if ($oldAvatar) {
            $this->supabaseStorage->delete($oldAvatar);
        }

        return back()->with('success', 'Foto profil telah dihapus.');
    }
}
