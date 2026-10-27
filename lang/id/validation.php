<?php

/*
 | Hanya aturan yang dipakai formulir akun, PIN, dan riwayat tontonan. Aturan
 | lain jatuh ke berkas bahasa Inggris bawaan framework (fallback_locale).
 */
return [

    'confirmed' => ':Attribute tidak sama dengan isian konfirmasinya.',
    'current_password' => 'Kata sandi saat ini salah.',
    'digits' => ':Attribute harus berisi :digits angka.',
    'email' => ':Attribute harus berupa alamat email yang benar.',
    'in' => ':Attribute yang dipilih tidak tersedia.',
    'integer' => ':Attribute harus berupa angka.',
    'lowercase' => ':Attribute harus memakai huruf kecil.',
    'max' => [
        'numeric' => ':Attribute tidak boleh lebih dari :max.',
        'string' => ':Attribute tidak boleh lebih dari :max karakter.',
    ],
    'min' => [
        'numeric' => ':Attribute minimal :min.',
        'string' => ':Attribute minimal :min karakter.',
    ],
    'password' => [
        'letters' => ':Attribute harus memuat setidaknya satu huruf.',
        'mixed' => ':Attribute harus memuat huruf besar dan huruf kecil.',
        'numbers' => ':Attribute harus memuat setidaknya satu angka.',
        'symbols' => ':Attribute harus memuat setidaknya satu simbol.',
        'uncompromised' => ':Attribute ini pernah bocor di internet. Pilih kata sandi lain.',
    ],
    'regex' => 'Format :attribute tidak sesuai.',
    'required' => ':Attribute wajib diisi.',
    'size' => [
        'string' => ':Attribute harus berisi :size karakter.',
    ],
    'string' => ':Attribute harus berupa teks.',
    'unique' => ':Attribute sudah dipakai akun lain.',

    'attributes' => [
        'code' => 'kode',
        'current_password' => 'kata sandi saat ini',
        'email' => 'email',
        'name' => 'nama',
        'password' => 'kata sandi',
        'password_confirmation' => 'konfirmasi kata sandi',
        'pin' => 'PIN',
        'recovery_code' => 'kode cadangan',
    ],

];
