<?php

namespace App\Console\Commands;

use App\Models\LegacyWooOrder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class ImportWooOrders extends Command
{
    protected $signature = 'import:woo-orders
                            {file : Path to exported WooCommerce orders JSON or JSON.gz file}
                            {--source=beta.novonex.tech : Source site identifier}';

    protected $description = 'Import legacy WooCommerce orders into the isolated legacy_woo_orders table for accounting';

    public function handle(): int
    {
        $filePath = (string) $this->argument('file');
        $sourceSite = (string) $this->option('source');

        if (! file_exists($filePath)) {
            $this->error("File not found: {$filePath}");
            return Command::FAILURE;
        }

        LegacyWooOrder::ensureTableExists();

        $content = file_get_contents($filePath);
        if ($content === false) {
            $this->error('Could not read file.');
            return Command::FAILURE;
        }

        if (str_starts_with($content, "\x1f\x8b")) {
            $decodedGz = @gzdecode($content);
            if ($decodedGz === false) {
                $this->error('Failed to decompress gzip file.');
                return Command::FAILURE;
            }
            $content = $decodedGz;
        }

        $decoded = json_decode($content, true);
        if (! is_array($decoded)) {
            $this->error('Invalid JSON file.');
            return Command::FAILURE;
        }

        if (isset($decoded['source_site']) && is_string($decoded['source_site']) && trim($decoded['source_site']) !== '') {
            $sourceSite = trim($decoded['source_site']);
        }

        $rawOrders = isset($decoded['orders']) && is_array($decoded['orders']) ? $decoded['orders'] : $decoded;
        $prepared = [];
        $skipped = 0;

        foreach ($rawOrders as $row) {
            if (! is_array($row)) {
                $skipped++;
                continue;
            }
            $norm = LegacyWooOrder::normalizeForUpsert($row, $sourceSite);
            if ($norm === null) {
                $skipped++;
                continue;
            }
            $prepared[$norm['source_site'] . ':' . $norm['wc_order_id']] = $norm;
        }

        $rows = array_values($prepared);
        $this->info('Importing ' . count($rows) . " WooCommerce orders from {$sourceSite}...");

        $updateColumns = [
            'order_number',
            'status',
            'payment_status',
            'customer_id',
            'customer_name',
            'customer_email',
            'customer_phone',
            'sender_phone',
            'currency',
            'subtotal',
            'discount_total',
            'total',
            'payment_method',
            'payment_method_title',
            'transaction_id',
            'coupon_codes',
            'items_count',
            'items_summary',
            'items',
            'customer_note',
            'meta',
            'ordered_at',
            'paid_at',
            'completed_at',
            'updated_at',
        ];

        $bar = $this->output->createProgressBar(count($rows));
        $bar->start();

        DB::transaction(function () use ($rows, $updateColumns, $bar) {
            foreach (array_chunk($rows, 250) as $chunk) {
                LegacyWooOrder::upsert($chunk, ['source_site', 'wc_order_id'], $updateColumns);
                $bar->advance(count($chunk));
            }
        });

        $bar->finish();
        $this->newLine(2);

        $totalRevenue = (float) LegacyWooOrder::paid()->sum('total');
        $this->info('Import complete! Processed: ' . count($rows) . ", Skipped: {$skipped}.");
        $this->info('Total Completed WooCommerce Revenue in DB: BDT ' . number_format($totalRevenue, 2));

        return Command::SUCCESS;
    }
}
